// Adapter registry. Each adapter turns statement rows into the normalized shape;
// file DECODING (CSV vs Excel) is handled by importService before the adapter
// runs, so one adapter serves both CSV and Excel of the same statement format.
//
// To add a bank: drop a `parseRows(records)` adapter under importers/banks/<x>/
// and register it here — no changes to the pipeline, endpoints, or data model.
import { mpesaAdapter } from './mpesa/statement.js';
import { equityAdapter } from './banks/equity/statement.js';

const adapters = new Map([
  [mpesaAdapter.key, mpesaAdapter],
  [equityAdapter.key, equityAdapter],
]);

export function getAdapter(key) {
  return adapters.get(key) || null;
}

// For the import UI's source picker. File adapters plus the text-paste SMS
// source (handled by a different endpoint — flagged with `text: true`).
export function listAdapters() {
  return [
    ...[...adapters.values()].map((a) => ({ key: a.key, label: a.label, text: false })),
    { key: 'mpesa-sms', label: 'M-Pesa SMS (paste text)', text: true },
  ];
}

// PDF handling is intentionally not wired yet: the M-Pesa PDF is password-
// protected and its text layout can't be parsed reliably without a real sample,
// and the emailed Excel/CSV is a far more robust source. importService throws
// this guidance if a .pdf is uploaded.
export const PDF_NOT_SUPPORTED =
  'PDF import is not enabled yet. Use the M-Pesa Excel/CSV export (more reliable), ' +
  'or share a sample PDF so a parser can be built for your exact layout.';

export default { getAdapter, listAdapters };
