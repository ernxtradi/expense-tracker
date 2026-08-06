// M-Pesa statement adapter.
//
// ASSUMED COLUMNS (from the official Safaricom statement — CSV and the emailed
// Excel share this layout). Verify against a real export and adjust `pick`
// aliases if yours differ:
//   Receipt No. | Completion Time | Details | Transaction Status | Paid In | Withdrawn | Balance
//
// Rules: "Paid In" > 0 -> income, "Withdrawn" > 0 -> expense. Receipt No. is the
// dedup key (externalRef). Only "Completed" rows are imported.
import { parseAmount, parseDate, pick } from '../normalize.js';

export const mpesaAdapter = {
  key: 'mpesa',
  label: 'M-Pesa statement (CSV / Excel)',

  parseRows(records) {
    const rows = [];
    for (const rec of records) {
      const status = String(pick(rec, ['Transaction Status', 'Status']) || '').toLowerCase();
      if (status && status !== 'completed') continue;

      const externalRef = String(pick(rec, ['Receipt No.', 'Receipt No', 'ReceiptNo']) || '').trim();
      const date = parseDate(pick(rec, ['Completion Time', 'Completion Date', 'Date']));
      const details = String(pick(rec, ['Details', 'Description', 'Narrative']) || '').trim();

      const paidIn = parseAmount(pick(rec, ['Paid In', 'PaidIn', 'Credit']));
      const withdrawn = parseAmount(pick(rec, ['Withdrawn', 'Withdraw', 'Debit']));

      if (paidIn === 0 && withdrawn === 0) continue; // skip balance/blank lines
      const type = paidIn > 0 ? 'income' : 'expense';
      const amount = paidIn > 0 ? paidIn : withdrawn;

      rows.push({
        date: date || new Date(),
        type,
        amount,
        merchant: extractCounterparty(details),
        note: details,
        externalRef: externalRef || null,
      });
    }
    return rows;
  },
};

// M-Pesa "Details" look like "Pay Bill to 888880 - KPLC PREPAID" or
// "Customer Transfer to 2547... - JOHN DOE". Take the human name after " - ".
function extractCounterparty(details) {
  if (!details) return '';
  const dash = details.split(' - ');
  if (dash.length > 1) return dash[dash.length - 1].trim();
  return details;
}

export default mpesaAdapter;
