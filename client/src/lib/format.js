// Display formatters. KES with thousands grouping; dates in a compact local form.

export function formatKES(value, { sign = false } = {}) {
  const n = Number(value || 0);
  const abs = Math.abs(n).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const prefix = n < 0 ? '-' : sign ? '+' : '';
  return `${prefix}Ksh ${abs}`;
}

export function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

// "2026-08" -> "Aug 26"
export function formatMonthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-KE', { month: 'short', year: '2-digit' });
}

// Local-date "YYYY-MM-DD" (NOT UTC). Using toISOString() here would roll back a
// day for anyone east of UTC in the hours after local midnight (e.g. Kenya,
// UTC+3, 00:00–03:00), silently mis-dating late-night quick-add entries.
export function toLocalISODate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO() {
  return toLocalISODate();
}
