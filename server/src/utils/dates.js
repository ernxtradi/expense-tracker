// Date-range helpers for filters. Clients send date-only strings ("YYYY-MM-DD");
// we interpret them as UTC so a stored date-only instant (also UTC midnight)
// compares consistently. The upper bound is made INCLUSIVE — a naive
// `new Date("2026-08-31")` is UTC midnight, which would drop the whole day the
// user selected.
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function rangeStart(value) {
  return new Date(value); // date-only -> UTC midnight (inclusive start)
}

export function rangeEnd(value) {
  if (DATE_ONLY.test(value)) return new Date(`${value}T23:59:59.999Z`);
  return new Date(value); // already a full timestamp
}

// Add whole months to a date, clamping the day to the target month's length so
// e.g. Jan 31 + 1 month -> Feb 28/29 rather than spilling into March.
export function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return d;
}

// Whole months between two dates (used to derive a loan term from start/due).
export function monthsBetween(start, end) {
  const s = new Date(start);
  const e = new Date(end);
  return (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
}
