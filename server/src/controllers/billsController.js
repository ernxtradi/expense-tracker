// Basic bill management. Recurrence auto-generation, overdue transitions and
// reminders are Phase 4; here we cover CRUD plus "mark paid", which logs the
// settling expense transaction and links it back to the bill.
import { Bill } from '../models/Bill.js';
import { Transaction } from '../models/Transaction.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../middleware/errorHandler.js';
import { effectiveBillStatus } from '../utils/billStatus.js';
import { rollForwardIfRecurring, refreshBillStatuses } from '../services/billService.js';

export const listBills = asyncHandler(async (req, res) => {
  await refreshBillStatuses(req.user.id); // persist overdue before listing
  const filter = { userId: req.user.id };
  if (req.query.status) filter.status = req.query.status;
  const bills = await Bill.find(filter).sort({ dueDate: 1 });
  // Compute overdue on read (persisted transition lands in Phase 4).
  const out = bills.map((b) => {
    const j = b.toJSON();
    j.status = effectiveBillStatus(j.status, j.dueDate);
    return j;
  });
  res.json({ bills: out });
});

export const createBill = asyncHandler(async (req, res) => {
  const fields = ['name', 'amount', 'dueDate', 'frequency', 'accountId', 'categoryId', 'reminderDaysBefore', 'autoGenerate'];
  const doc = { userId: req.user.id };
  for (const f of fields) if (f in req.body) doc[f] = req.body[f];
  const bill = await Bill.create(doc);
  res.status(201).json(bill);
});

export const updateBill = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ _id: req.params.id, userId: req.user.id });
  if (!bill) throw httpError(404, 'Bill not found');
  const updatable = ['name', 'amount', 'dueDate', 'frequency', 'accountId', 'categoryId', 'status', 'reminderDaysBefore', 'autoGenerate'];
  for (const key of updatable) if (key in req.body) bill[key] = req.body[key];
  await bill.save();
  res.json(bill);
});

export const deleteBill = asyncHandler(async (req, res) => {
  const bill = await Bill.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
  if (!bill) throw httpError(404, 'Bill not found');
  res.json({ ok: true });
});

// Marks a bill paid. If it has an account, logs the expense transaction and
// links it. Idempotent-ish: refuses if already paid.
export const payBill = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ _id: req.params.id, userId: req.user.id });
  if (!bill) throw httpError(404, 'Bill not found');
  if (bill.status === 'paid') throw httpError(409, 'Bill is already paid');

  let txn = null;
  const accountId = req.body.accountId || bill.accountId;
  if (accountId) {
    txn = await Transaction.create({
      userId: req.user.id,
      accountId,
      type: 'expense',
      amount: bill.amount,
      date: req.body.date ? new Date(req.body.date) : new Date(),
      categoryId: bill.categoryId || null,
      note: `Bill: ${bill.name}`,
      merchant: bill.name,
      source: 'manual',
    });
    bill.linkedTransactionId = txn.id;
  }
  // Recurring bills roll forward to their next occurrence; one-off bills settle.
  if (bill.frequency === 'once') {
    bill.status = 'paid';
  } else {
    rollForwardIfRecurring(bill);
  }
  await bill.save();
  res.json({ bill, transaction: txn });
});
