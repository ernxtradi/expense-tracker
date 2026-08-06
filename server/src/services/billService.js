// Bill lifecycle: overdue transitions, recurrence roll-forward, and reminders.
import { Bill } from '../models/Bill.js';
import { addMonths } from '../utils/dates.js';
import { toNumber } from '../utils/money.js';

// The next occurrence of a recurring bill after `from`.
export function nextOccurrence(from, frequency) {
  const d = new Date(from);
  switch (frequency) {
    case 'weekly':
      d.setDate(d.getDate() + 7);
      return d;
    case 'monthly':
      return addMonths(d, 1);
    case 'quarterly':
      return addMonths(d, 3);
    case 'yearly':
      return addMonths(d, 12);
    default:
      return null; // 'once' has no next occurrence
  }
}

// Persist upcoming -> overdue for any bill past its due date. Returns count.
export async function refreshBillStatuses(userId, now = new Date()) {
  const res = await Bill.updateMany(
    { userId, status: 'upcoming', dueDate: { $lt: now } },
    { $set: { status: 'overdue' } },
  );
  return res.modifiedCount || 0;
}

// After a recurring bill is paid, roll it forward to its next occurrence instead
// of leaving it terminal. `once` bills stay paid. Mutates + returns the bill.
export function rollForwardIfRecurring(bill) {
  if (bill.frequency === 'once') return bill;
  const next = nextOccurrence(bill.dueDate, bill.frequency);
  if (!next) return bill;
  bill.dueDate = next;
  bill.status = 'upcoming';
  bill.linkedTransactionId = null; // the payment lives on as a transaction
  return bill;
}

// Bills that warrant a nudge: overdue, or due within `reminderDaysBefore` days.
export async function dueReminders(userId, now = new Date()) {
  const bills = await Bill.find({ userId, status: { $in: ['upcoming', 'overdue'] } })
    .sort({ dueDate: 1 })
    .lean();
  const reminders = [];
  for (const b of bills) {
    const due = new Date(b.dueDate);
    const daysUntil = Math.ceil((due - now) / (1000 * 60 * 60 * 24));
    const isOverdue = due < now;
    if (isOverdue || daysUntil <= (b.reminderDaysBefore ?? 3)) {
      reminders.push({
        id: b._id.toString(),
        name: b.name,
        amount: toNumber(b.amount), // Decimal128 -> number (Number() would be NaN)
        dueDate: b.dueDate,
        daysUntil,
        status: isOverdue ? 'overdue' : 'upcoming',
      });
    }
  }
  return reminders;
}
