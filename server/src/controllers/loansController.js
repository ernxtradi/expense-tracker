// Basic loan management + repayment logging. Amortization schedule generation
// (flat/reducing) and interest are Phase 4; here outstanding balance is simply
// principal minus repayments, which is correct for interest-free/informal loans
// and a safe starting point for the rest.
import { Loan } from '../models/Loan.js';
import { Transaction } from '../models/Transaction.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../middleware/errorHandler.js';
import { toDecimal, subtract, sum } from '../utils/money.js';
import {
  generateSchedule,
  scheduleTotals,
  applyRepaymentsToSchedule,
} from '../services/loanService.js';

export const listLoans = asyncHandler(async (req, res) => {
  const filter = { userId: req.user.id };
  if (req.query.direction) filter.direction = req.query.direction;
  if (req.query.status) filter.status = req.query.status;
  const loans = await Loan.find(filter).sort({ startDate: -1 });
  res.json({ loans });
});

export const getLoan = asyncHandler(async (req, res) => {
  const loan = await Loan.findOne({ _id: req.params.id, userId: req.user.id });
  if (!loan) throw httpError(404, 'Loan not found');
  res.json({ ...loan.toJSON(), scheduleTotals: scheduleTotals(loan.schedule || []) });
});

export const createLoan = asyncHandler(async (req, res) => {
  const fields = ['direction', 'counterparty', 'source', 'principal', 'interestRate', 'interestType', 'startDate', 'dueDate', 'termMonths', 'accountId', 'note'];
  const doc = { userId: req.user.id };
  for (const f of fields) if (f in req.body) doc[f] = req.body[f];
  // Outstanding starts at the full principal.
  doc.outstandingBalance = req.body.principal;
  const loan = await Loan.create(doc);
  // Auto-generate an amortization schedule when a term is derivable.
  const schedule = generateSchedule(loan);
  if (schedule.length) {
    loan.schedule = schedule;
    await loan.save();
  }
  res.status(201).json(loan);
});

// Regenerate the amortization schedule, optionally updating the terms first.
export const regenerateSchedule = asyncHandler(async (req, res) => {
  const loan = await Loan.findOne({ _id: req.params.id, userId: req.user.id });
  if (!loan) throw httpError(404, 'Loan not found');
  for (const key of ['interestRate', 'interestType', 'termMonths', 'dueDate', 'startDate']) {
    if (key in req.body) loan[key] = req.body[key];
  }
  const schedule = generateSchedule(loan);
  if (!schedule.length) {
    throw httpError(400, 'Cannot build a schedule without a term (set termMonths or a dueDate).');
  }
  loan.schedule = schedule;
  applyRepaymentsToSchedule(loan);
  await loan.save();
  res.json({ ...loan.toJSON(), scheduleTotals: scheduleTotals(loan.schedule) });
});

export const updateLoan = asyncHandler(async (req, res) => {
  const loan = await Loan.findOne({ _id: req.params.id, userId: req.user.id });
  if (!loan) throw httpError(404, 'Loan not found');
  const updatable = ['counterparty', 'source', 'interestRate', 'interestType', 'dueDate', 'termMonths', 'accountId', 'note', 'status'];
  for (const key of updatable) if (key in req.body) loan[key] = req.body[key];
  await loan.save();
  res.json(loan);
});

export const deleteLoan = asyncHandler(async (req, res) => {
  const loan = await Loan.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
  if (!loan) throw httpError(404, 'Loan not found');
  res.json({ ok: true });
});

// Log a repayment. Optionally records the matching cash transaction:
//   owed-by-me  -> expense (I pay out)
//   owed-to-me  -> income  (I receive)
export const addRepayment = asyncHandler(async (req, res) => {
  const loan = await Loan.findOne({ _id: req.params.id, userId: req.user.id });
  if (!loan) throw httpError(404, 'Loan not found');

  const { amount, date, note, accountId } = req.body;
  if (!amount || toDecimal(amount).lte(0)) throw httpError(400, 'Repayment amount must be positive');

  let txn = null;
  if (accountId) {
    txn = await Transaction.create({
      userId: req.user.id,
      accountId,
      type: loan.direction === 'owed-by-me' ? 'expense' : 'income',
      amount,
      date: date ? new Date(date) : new Date(),
      note: note || `Loan repayment: ${loan.counterparty}`,
      merchant: loan.counterparty,
      source: 'manual',
    });
  }

  loan.repayments.push({ amount, date: date ? new Date(date) : new Date(), note, transactionId: txn?.id });
  const repaid = sum(loan.repayments.map((r) => r.amount));
  const outstanding = subtract(loan.principal, repaid);
  loan.outstandingBalance = outstanding.toString();
  if (outstanding.lte(0)) loan.status = 'paid';
  applyRepaymentsToSchedule(loan); // reflect progress on the schedule view
  await loan.save();

  res.status(201).json({ loan, transaction: txn });
});
