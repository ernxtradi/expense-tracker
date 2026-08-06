// OPTIONAL / heuristic: parse pasted M-Pesa confirmation SMS into normalized
// rows. SMS wording varies by transaction type and changes over time, so treat
// results as a draft to review — the same review-before-commit flow applies.
// Feed one message per line (or blank-line-separated).
import { parseAmount, parseDate } from '../normalize.js';

function parseOne(raw) {
  const msg = raw.trim();
  if (!msg || !/confirmed/i.test(msg)) return null;

  const amtM = msg.match(/Ksh\s?([\d,]+\.\d{2})/i);
  if (!amtM) return null;
  const amount = parseAmount(amtM[1]);

  const receipt = (msg.match(/^([A-Z0-9]{6,12})\b/) || [])[1] || null;
  const type = /you have received|received Ksh/i.test(msg) ? 'income' : 'expense';

  let merchant = '';
  let m;
  if (type === 'income' && (m = msg.match(/from\s+(.+?)(?:\s+(?:254\d+|07\d+|01\d+)|\s+on\b)/i))) {
    merchant = m[1];
  } else if (
    (m = msg.match(/(?:sent to|paid to)\s+(.+?)(?:\s+for account|\s+(?:254\d+|07\d+|01\d+)|\s+on\b|\.)/i))
  ) {
    merchant = m[1];
  } else if (/airtime/i.test(msg)) {
    merchant = 'Airtime';
  } else if ((m = msg.match(/withdraw(?:n)?\s+from\s+(.+?)\s+on\b/i))) {
    merchant = m[1];
  }

  const dM = msg.match(/on\s+(\d{1,2}\/\d{1,2}\/\d{2,4})/i);
  const date = dM ? parseDate(dM[1]) : null;

  return {
    date: date || new Date(),
    type,
    amount,
    merchant: merchant.trim(),
    note: msg,
    externalRef: receipt,
  };
}

export function parseSms(text) {
  return String(text || '')
    .split(/\n+/)
    .map(parseOne)
    .filter(Boolean);
}

export const mpesaSmsAdapter = {
  key: 'mpesa-sms',
  label: 'M-Pesa SMS (paste text)',
  parseText: parseSms,
};

export default mpesaSmsAdapter;
