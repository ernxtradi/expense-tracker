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
