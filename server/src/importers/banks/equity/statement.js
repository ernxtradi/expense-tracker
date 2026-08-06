// Equity Bank statement adapter (first bank adapter — the template for others).
//
// ASSUMED COLUMNS (typical Kenyan bank CSV export). Verify against a real Equity
// statement and adjust `pick` aliases if yours differ:
//   Transaction Date | Value Date | Narrative | Debit | Credit | Balance | [Reference]
//
// Rules: Debit > 0 -> expense, Credit > 0 -> income. Reference (if present) is
// the dedup key; many bank exports omit a per-row ref, in which case dedup falls
// back to manual review (rows won't be flagged as duplicates).
import { parseAmount, parseDate, pick } from '../../normalize.js';

export const equityAdapter = {
  key: 'equity',
  label: 'Equity Bank statement (CSV)',

  parseRows(records) {
    const rows = [];
    for (const rec of records) {
      const date = parseDate(pick(rec, ['Transaction Date', 'Date', 'Value Date', 'Posting Date']));
      const narrative = String(pick(rec, ['Narrative', 'Description', 'Details', 'Transaction Details']) || '').trim();
      const debit = parseAmount(pick(rec, ['Debit', 'Withdrawal', 'Dr']));
      const credit = parseAmount(pick(rec, ['Credit', 'Deposit', 'Cr']));
      const ref = String(pick(rec, ['Reference', 'Ref', 'Transaction Ref', 'Cheque No']) || '').trim();

      if (debit === 0 && credit === 0) continue;
      const type = credit > 0 ? 'income' : 'expense';
      const amount = credit > 0 ? credit : debit;

      rows.push({
        date: date || new Date(),
        type,
        amount,
        merchant: narrative.split(/\s{2,}|\/|-/)[0].trim() || narrative,
        note: narrative,
        externalRef: ref || null,
      });
    }
    return rows;
  },
};

export default equityAdapter;
