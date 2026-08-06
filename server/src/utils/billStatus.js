// Bills don't get flipped to "overdue" in the DB until Phase 4 (billService).
// Until then, compute it on read so a past-due bill doesn't display as
// "upcoming" in normal ink. Paid bills are never overridden.
export function effectiveBillStatus(status, dueDate, now = new Date()) {
  if (status === 'upcoming' && dueDate && new Date(dueDate) < now) return 'overdue';
  return status;
}
