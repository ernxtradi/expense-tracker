// Shared helpers every statement adapter uses to turn raw cells into the one
// normalized row shape the import pipeline expects:
//   { date: Date, type: 'income'|'expense', amount: Number(>0), merchant, note, externalRef }

// "1,234.50" | "1234.5" | "-" | "" -> Number or 0
export function parseAmount(raw) {
  if (raw === null || raw === undefined) return 0;
  const cleaned = String(raw).replace(/[,\s]/g, '').replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

// Tolerant date parsing for the formats these statements use. Accepts
// "YYYY-MM-DD HH:mm:ss", "DD/MM/YYYY", "DD-MM-YYYY", ISO. Returns Date or null.
export function parseDate(raw) {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const s = String(raw).trim();

  // DD/MM/YYYY or DD-MM-YYYY (optionally with time) — day-first, as used in KE.
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmy) {
    let [, d, m, y, hh = '0', mm = '0', ss = '0'] = dmy;
    if (y.length === 2) y = `20${y}`;
    const dt = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // ISO-ish "YYYY-MM-DD[ T]HH:mm:ss"
  const iso = new Date(s.replace(' ', 'T'));
  return Number.isNaN(iso.getTime()) ? null : iso;
}

// Header lookup that's tolerant of case/spacing/punctuation differences.
export function pick(row, names) {
  const norm = (k) => k.toLowerCase().replace(/[^a-z0-9]/g, '');
  const map = new Map(Object.keys(row).map((k) => [norm(k), k]));
  for (const name of names) {
    const key = map.get(norm(name));
    if (key !== undefined) return row[key];
  }
  return undefined;
}
