// Dashboard aggregations. One rule underpins every income/expense total here:
// match `isSplitParent: false` so split CHILDREN are counted and split PARENTS
// are not (the parent carries no category and would double-count). Transfers are
// naturally excluded by filtering on type income/expense.
import mongoose from 'mongoose';
import { Transaction } from '../models/Transaction.js';
import { Category } from '../models/Category.js';
import { Loan } from '../models/Loan.js';
import { Bill } from '../models/Bill.js';
import { toNumber, toDecimal, Decimal } from '../utils/money.js';
import { rangeStart, rangeEnd } from '../utils/dates.js';
import { effectiveBillStatus } from '../utils/billStatus.js';
import { dueReminders } from './billService.js';
import { accountsWithBalances } from './balanceService.js';

const oid = (id) => new mongoose.Types.ObjectId(id);

function dateMatch(from, to) {
  const m = {};
  if (from) m.$gte = rangeStart(from);
  if (to) m.$lte = rangeEnd(to); // inclusive of the selected end day
  return Object.keys(m).length ? m : undefined;
}

// Totals of income and expense over a period (transfers excluded).
export async function incomeExpenseTotals(userId, { from, to } = {}) {
  const match = { userId: oid(userId), isSplitParent: false, type: { $in: ['income', 'expense'] } };
  const d = dateMatch(from, to);
  if (d) match.date = d;

  const rows = await Transaction.aggregate([
    { $match: match },
    { $group: { _id: '$type', total: { $sum: '$amount' } } },
  ]);

  let income = new Decimal(0);
  let expense = new Decimal(0);
  for (const r of rows) {
    if (r._id === 'income') income = toDecimal(r.total);
    if (r._id === 'expense') expense = toDecimal(r.total);
  }
  return {
    income: income.toNumber(),
    expense: expense.toNumber(),
    net: income.minus(expense).toNumber(),
  };
}

// Spending (or income) grouped by category, largest first — feeds the pie/bar.
export async function byCategory(userId, { type = 'expense', from, to } = {}) {
  const match = { userId: oid(userId), isSplitParent: false, type };
  const d = dateMatch(from, to);
  if (d) match.date = d;

  const rows = await Transaction.aggregate([
    { $match: match },
    { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
    { $sort: { total: -1 } },
  ]);

  const cats = await Category.find({ userId }).lean();
  const byId = new Map(cats.map((c) => [c._id.toString(), c]));

  return rows.map((r) => {
    const cat = r._id ? byId.get(r._id.toString()) : null;
    return {
      categoryId: r._id ? r._id.toString() : null,
      name: cat ? cat.name : 'Uncategorized',
      color: cat ? cat.color : '#8d99ae',
      total: toNumber(r.total),
    };
  });
}

// Monthly income vs expense for the last `months` months (optionally one account).
export async function monthlyTrend(userId, { months = 6, accountId } = {}) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

  const match = {
    userId: oid(userId),
    isSplitParent: false,
    type: { $in: ['income', 'expense'] },
    date: { $gte: start },
  };
  if (accountId) match.accountId = oid(accountId);

  const rows = await Transaction.aggregate([
    { $match: match },
    {
      $group: {
        _id: { y: { $year: '$date' }, m: { $month: '$date' }, type: '$type' },
        total: { $sum: '$amount' },
      },
    },
  ]);

  // Build a zero-filled series so months with no activity still render.
  const series = [];
  const index = new Map();
  for (let i = 0; i < months; i += 1) {
    const dt = new Date(start.getFullYear(), start.getMonth() + i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const point = { month: key, income: 0, expense: 0 };
    series.push(point);
    index.set(key, point);
  }
  for (const r of rows) {
    const key = `${r._id.y}-${String(r._id.m).padStart(2, '0')}`;
    const point = index.get(key);
    if (point) point[r._id.type] = toNumber(r.total);
  }
  return series;
}

// Everything the dashboard needs in one call.
export async function dashboardSummary(userId, { from, to } = {}) {
  const [{ accounts, totalCash }, totals, expenseByCategory, trend, loans, upcomingBills] =
    await Promise.all([
      accountsWithBalances(userId),
      incomeExpenseTotals(userId, { from, to }),
      byCategory(userId, { type: 'expense', from, to }),
      monthlyTrend(userId, { months: 6 }),
      Loan.find({ userId, status: 'active' }).lean(),
      Bill.find({ userId, status: { $in: ['upcoming', 'overdue'] } })
        .sort({ dueDate: 1 })
        .limit(5)
        .lean(),
    ]);

  const reminders = await dueReminders(userId);

  let owedByMe = new Decimal(0);
  let owedToMe = new Decimal(0);
  for (const l of loans) {
    const bal = toDecimal(l.outstandingBalance ?? l.principal);
    if (l.direction === 'owed-by-me') owedByMe = owedByMe.plus(bal);
    else owedToMe = owedToMe.plus(bal);
  }

  return {
    totalCash,
    accounts,
    income: totals.income,
    expense: totals.expense,
    net: totals.net,
    expenseByCategory,
    trend,
    loans: { owedByMe: owedByMe.toNumber(), owedToMe: owedToMe.toNumber(), count: loans.length },
    reminders,
    upcomingBills: upcomingBills.map((b) => ({
      id: b._id.toString(),
      name: b.name,
      amount: toNumber(b.amount),
      dueDate: b.dueDate,
      status: effectiveBillStatus(b.status, b.dueDate),
    })),
  };
}
