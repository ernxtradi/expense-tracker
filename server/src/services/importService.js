// Statement import pipeline:
//   file buffer --(readRecords)--> row objects --(adapter.parseRows)-->
//   normalized rows --(dedup + category proposal)--> pending ImportBatch
// The user reviews the batch, then commitBatch() writes the chosen rows as
// Transactions (deduped by externalRef).
import ExcelJS from 'exceljs';
import { parse as parseCsv } from 'csv-parse/sync';
import mongoose from 'mongoose';
import { ImportBatch } from '../models/ImportBatch.js';
import { Transaction } from '../models/Transaction.js';
import { Account } from '../models/Account.js';
import { getAdapter, PDF_NOT_SUPPORTED } from '../importers/registry.js';
import { parseSms } from '../importers/mpesa/sms.js';
import { buildProposer } from './categorize.js';
import { httpError } from '../middleware/errorHandler.js';

// Header tokens we recognize across supported statements — used to locate the
// header row even when the file has summary/preamble lines above it.
const HEADER_TOKENS = new Set([
  'receiptno', 'completiontime', 'details', 'paidin', 'withdrawn', 'transactionstatus', 'balance',
  'transactiondate', 'valuedate', 'narrative', 'description', 'debit', 'credit', 'reference',
]);
const norm = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// From an array-of-arrays (rows of cells), find the header row and return record
// objects keyed by that header.
function rowsToRecords(rows) {
  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 25); i += 1) {
    const hits = rows[i].filter((c) => HEADER_TOKENS.has(norm(c))).length;
    if (hits >= 2) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) {
    throw httpError(422, 'Could not find a recognizable header row in this file.');
  }
  const header = rows[headerIdx].map((c) => String(c ?? '').trim());
  const records = [];
  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const cells = rows[i];
    if (!cells || cells.every((c) => c === '' || c === null || c === undefined)) continue;
    const rec = {};
    header.forEach((h, j) => {
      if (h) rec[h] = cells[j];
    });
    records.push(rec);
  }
  return records;
}

async function readRecords(buffer, fileName) {
  const ext = (fileName || '').toLowerCase().split('.').pop();
  if (ext === 'pdf') throw httpError(422, PDF_NOT_SUPPORTED);

  if (ext === 'xlsx' || ext === 'xls') {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.worksheets[0];
    if (!ws) throw httpError(422, 'The spreadsheet has no worksheets.');
    const rows = [];
    ws.eachRow((row) => rows.push(row.values.slice(1))); // values[0] is a placeholder
    return rowsToRecords(rows);
  }

  // Default: CSV. Parse to arrays first so we can locate the header ourselves.
  const rows = parseCsv(buffer.toString('utf8'), {
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  });
  return rowsToRecords(rows);
}

// Shared staging: dedup, propose categories, and persist a pending ImportBatch.
// Used by both the file and SMS paths.
async function stageRows(userId, { source, accountId, fileName, parsed }) {
  if (!mongoose.isValidObjectId(accountId) || !(await Account.exists({ _id: accountId, userId }))) {
    throw httpError(400, 'Unknown account');
  }
  if (!parsed || parsed.length === 0) {
    throw httpError(422, 'No transactions were found to import.');
  }

  const propose = await buildProposer(userId);

  // Dedup: which externalRefs already exist for this user?
  const refs = parsed.map((r) => r.externalRef).filter(Boolean);
  const existing = refs.length
    ? await Transaction.find({ userId, externalRef: { $in: refs } }).select('externalRef').lean()
    : [];
  const seen = new Set(existing.map((t) => t.externalRef));

  const rows = parsed.map((r) => {
    const isDuplicate = !!(r.externalRef && seen.has(r.externalRef));
    return {
      ...r,
      proposedCategoryId: r.type === 'expense' || r.type === 'income' ? propose(r) : null,
      isDuplicate,
      include: !isDuplicate, // default: import everything except known duplicates
    };
  });

  return ImportBatch.create({ userId, source, fileName, accountId, status: 'pending', rows });
}

// Parse + stage a statement FILE into a pending ImportBatch for review.
export async function createImportBatch(userId, { source, accountId, buffer, fileName }) {
  const adapter = getAdapter(source);
  if (!adapter) throw httpError(400, `Unknown statement source: ${source}`);
  const records = await readRecords(buffer, fileName);
  const parsed = adapter.parseRows(records);
  return stageRows(userId, { source, accountId, fileName, parsed });
}

// Parse + stage pasted M-Pesa SMS text into a pending ImportBatch for review.
export async function createSmsImportBatch(userId, { accountId, text }) {
  const parsed = parseSms(text);
  return stageRows(userId, { source: 'mpesa-sms', accountId, fileName: 'SMS paste', parsed });
}

// Commit the user-approved rows into Transactions. Idempotent-ish: a re-run
// skips rows already imported (externalRef unique index) rather than erroring.
export async function commitImportBatch(userId, batchId, decisions) {
  const batch = await ImportBatch.findOne({ _id: batchId, userId });
  if (!batch) throw httpError(404, 'Import batch not found');
  if (batch.status !== 'pending') throw httpError(409, 'This batch has already been processed');

  // Optional per-row overrides from the review UI, keyed by row _id.
  const overrides = new Map((decisions || []).map((d) => [d.rowId, d]));

  let imported = 0;
  let skipped = 0;
  for (const row of batch.rows) {
    const ovr = overrides.get(row._id.toString()) || {};
    const include = ovr.include ?? row.include;
    if (!include || row.isDuplicate) {
      skipped += 1;
      continue;
    }
    try {
      await Transaction.create({
        userId,
        accountId: batch.accountId,
        type: row.type,
        amount: row.amount,
        date: row.date,
        categoryId: ovr.categoryId ?? row.proposedCategoryId ?? null,
        merchant: row.merchant,
        note: row.note,
        source: 'statement-import',
        externalRef: row.externalRef || null,
      });
      imported += 1;
    } catch (err) {
      if (err.code === 11000) skipped += 1; // already imported concurrently
      else throw err;
    }
  }

  batch.status = 'confirmed';
  await batch.save();
  return { imported, skipped };
}
