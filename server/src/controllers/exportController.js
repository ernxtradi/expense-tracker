// CSV export of transactions and a category summary. No dependency — we build
// RFC-4180-ish CSV directly. (PDF export is handled client-side via a printable
// report page, so the server stays lean.)
import { Transaction } from '../models/Transaction.js';
import { Account } from '../models/Account.js';
import { Category } from '../models/Category.js';
import { byCategory } from '../services/reportsService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { toNumber } from '../utils/money.js';
import { rangeStart, rangeEnd } from '../utils/dates.js';

const esc = (v) => {
  let s = v === null || v === undefined ? '' : String(v);
  // CSV formula-injection guard for TEXT cells: a value starting with = + - @
  // (or a control char) can execute in Excel/Sheets. Prefix a single quote to
  // neutralize it. Numbers are exported as-is (amounts are non-negative).
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (headers, rows) =>
  [headers.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');

function sendCsv(res, filename, csv) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
}

// GET /api/export/transactions.csv — same filters as the transactions list.
export const exportTransactions = asyncHandler(async (req, res) => {
  const { dateFrom, dateTo, accountId, categoryId, type, search } = req.query;
  const filter = { userId: req.user.id, splitParentId: null };
  if (categoryId) {
    filter.isSplitParent = false;
    filter.categoryId = categoryId;
  }
  if (accountId) filter.$or = [{ accountId }, { counterAccountId: accountId }];
  if (type) filter.type = type;
  if (dateFrom || dateTo) {
    filter.date = {};
    if (dateFrom) filter.date.$gte = rangeStart(dateFrom);
    if (dateTo) filter.date.$lte = rangeEnd(dateTo);
  }
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = [{ $or: [{ merchant: rx }, { note: rx }] }];
  }

  const [txns, accounts, categories] = await Promise.all([
    Transaction.find(filter).sort({ date: -1 }).lean(),
    Account.find({ userId: req.user.id }).lean(),
    Category.find({ userId: req.user.id }).lean(),
  ]);
  const accName = new Map(accounts.map((a) => [a._id.toString(), a.name]));
  const catName = new Map(categories.map((c) => [c._id.toString(), c.name]));

  const rows = txns.map((t) => [
    new Date(t.date).toISOString().slice(0, 10),
    t.type,
    accName.get(t.accountId?.toString()) || '',
    t.counterAccountId ? accName.get(t.counterAccountId.toString()) || '' : '',
    t.categoryId ? catName.get(t.categoryId.toString()) || '' : '',
    t.merchant || '',
    t.note || '',
    toNumber(t.amount),
    t.source,
    t.externalRef || '',
  ]);

  const csv = toCsv(
    ['Date', 'Type', 'Account', 'To Account', 'Category', 'Merchant', 'Note', 'Amount', 'Source', 'Ref'],
    rows,
  );
  sendCsv(res, 'transactions.csv', csv);
});

// GET /api/export/summary.csv?type=expense&from&to — category totals.
export const exportSummary = asyncHandler(async (req, res) => {
  const { type = 'expense', from, to } = req.query;
  const cats = await byCategory(req.user.id, { type, from, to });
  const rows = cats.map((c) => [c.name, c.total]);
  const csv = toCsv(['Category', 'Total'], rows);
  sendCsv(res, `summary-${type}.csv`, csv);
});
