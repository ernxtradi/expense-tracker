import mongoose from 'mongoose';
import { StkPush } from '../models/StkPush.js';
import { Account } from '../models/Account.js';
import { Bill } from '../models/Bill.js';
import { Transaction } from '../models/Transaction.js';
import { isConfigured, stkPush, normalizePhone } from '../integrations/daraja/client.js';
import { parseStkCallback } from '../integrations/daraja/callback.js';
import { rollForwardIfRecurring } from '../services/billService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../middleware/errorHandler.js';

// GET /api/daraja/status — is Daraja wired up? (drives the UI's affordances)
export const getStatus = asyncHandler(async (req, res) => {
  res.json({ configured: isConfigured() });
});

// POST /api/daraja/stk — initiate a payment. Records a pending StkPush BEFORE
// calling Daraja so the (unauthenticated) callback can be correlated back.
export const initiate = asyncHandler(async (req, res) => {
  if (!isConfigured()) {
    throw httpError(503, 'M-Pesa (Daraja) is not configured. Add DARAJA_* keys to .env.');
  }
  const { accountId, amount, phone, accountReference, description, categoryId, billId } = req.body;
  if (!accountId || !amount || !phone) throw httpError(400, 'accountId, amount and phone are required');
  if (!mongoose.isValidObjectId(accountId) || !(await Account.exists({ _id: accountId, userId: req.user.id }))) {
    throw httpError(400, 'Unknown account');
  }

  const push = await StkPush.create({
    userId: req.user.id,
    accountId,
    categoryId: categoryId || null,
    billId: billId || null,
    amount,
    phone: normalizePhone(phone),
    accountReference,
    description,
    status: 'pending',
  });

  try {
    const resp = await stkPush({ amount, phone, accountReference, description });
    push.merchantRequestId = resp.MerchantRequestID;
    push.checkoutRequestId = resp.CheckoutRequestID;
    await push.save();
    res.status(201).json({
      id: push.id,
      checkoutRequestId: resp.CheckoutRequestID,
      customerMessage: resp.CustomerMessage,
    });
  } catch (err) {
    push.status = 'failed';
    push.resultDesc = err.message;
    await push.save();
    throw httpError(502, `M-Pesa request failed: ${err.message}`);
  }
});

// GET /api/daraja/stk/:id — poll the status of a push (from our record).
export const getPush = asyncHandler(async (req, res) => {
  const push = await StkPush.findOne({ _id: req.params.id, userId: req.user.id });
  if (!push) throw httpError(404, 'STK push not found');
  res.json({ push });
});

// POST /api/daraja/callback — PUBLIC endpoint Safaricom posts results to.
// Trust nothing except a CheckoutRequestID matching a pending push we created.
// Always 200 so Safaricom doesn't retry forever; we log/skip anything odd.
export const callback = asyncHandler(async (req, res) => {
  const parsed = parseStkCallback(req.body);
  if (!parsed || !parsed.checkoutRequestId) {
    return res.json({ ResultCode: 0, ResultDesc: 'Ignored' });
  }

  const push = await StkPush.findOne({ checkoutRequestId: parsed.checkoutRequestId });
  // Unknown, or already finalized (idempotent against Safaricom retries).
  if (!push || push.status !== 'pending') {
    return res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  }

  push.resultCode = parsed.resultCode;
  push.resultDesc = parsed.resultDesc;

  if (parsed.resultCode !== 0) {
    push.status = 'failed';
    await push.save();
    return res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  }

  // Success: record the expense transaction, deduped by the M-Pesa receipt.
  push.status = 'success';
  push.mpesaReceipt = parsed.mpesaReceipt;
  push.mpesaTransactionDate = parsed.transactionDate;

  try {
    const txn = await Transaction.create({
      userId: push.userId,
      accountId: push.accountId,
      type: 'expense',
      amount: parsed.amount ?? push.amount,
      date: parsed.transactionDate || new Date(),
      categoryId: push.categoryId || null,
      note: push.description || 'M-Pesa payment',
      merchant: push.accountReference,
      source: 'daraja',
      externalRef: parsed.mpesaReceipt || null,
    });
    push.transactionId = txn.id;

    // If this paid a bill, settle/roll it forward.
    if (push.billId) {
      const bill = await Bill.findOne({ _id: push.billId, userId: push.userId });
      if (bill && bill.status !== 'paid') {
        bill.linkedTransactionId = txn.id;
        if (bill.frequency === 'once') bill.status = 'paid';
        else rollForwardIfRecurring(bill);
        await bill.save();
      }
    }
  } catch (err) {
    if (err.code !== 11000) throw err; // duplicate receipt -> already recorded
  }

  await push.save();
  return res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});
