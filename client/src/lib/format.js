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

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
