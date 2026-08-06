// Recurring income: materialize real income Transactions from RecurringTemplate
// records when they come due, catching up any missed periods. Runs on read (see
// maintenanceService) so it needs no separate cron; a periodic tick can also
// call it.
import { RecurringTemplate } from '../models/RecurringTemplate.js';
import { Transaction } from '../models/Transaction.js';
import { nextOccurrence } from './billService.js';

const MAX_CATCHUP = 60; // guard against runaway generation on a stale template

export async function materializeDueIncome(userId, now = new Date()) {
  const templates = await RecurringTemplate.find({
    userId,
    active: true,
    nextRunDate: { $lte: now },
  });

  let created = 0;
  for (const t of templates) {
    let runDate = new Date(t.nextRunDate);
    let iterations = 0;
    while (runDate <= now && iterations < MAX_CATCHUP) {
      await Transaction.create({
        userId,
        accountId: t.accountId,
        type: 'income',
        amount: t.amount,
        date: runDate,
        categoryId: t.categoryId || null,
        note: t.note || t.name,
        merchant: t.name,
        source: 'manual',
      });
      created += 1;

      const next = nextOccurrence(runDate, t.frequency);
      if (!next) {
        // 'once' template — fire a single time then deactivate.
        t.active = false;
        runDate = new Date(now.getTime() + 1);
        break;
      }
      runDate = next;
      iterations += 1;
    }
    t.nextRunDate = runDate;
    await t.save();
  }
  return created;
}
