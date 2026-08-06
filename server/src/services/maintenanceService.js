// Cheap per-user upkeep run on read (dashboard / bills list): flip overdue bills
// and materialize any due recurring income. Idempotent and safe to call often.
// A periodic tick (server/src/jobs) can call the same function.
import { refreshBillStatuses } from './billService.js';
import { materializeDueIncome } from './recurringService.js';

export async function runMaintenance(userId, now = new Date()) {
  const [overdue, income] = await Promise.all([
    refreshBillStatuses(userId, now),
    materializeDueIncome(userId, now),
  ]);
  return { overdueMarked: overdue, incomeGenerated: income };
}
