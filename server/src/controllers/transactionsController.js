import mongoose from 'mongoose';
import { Transaction } from '../models/Transaction.js';
import { Account } from '../models/Account.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../middleware/errorHandler.js';
import { toDecimal128, toDecimal, sum } from '../utils/money.js';
import { rangeStart, rangeEnd } from '../utils/dates.js';

async function assertOwnedAccount(userId, accountId, label = 'account') {
  if (!accountId || !mongoose.isValidObjectId(accountId)) {
    throw httpError(400, `Invalid ${label}`);
  }
  const exists = await Account.exists({ _id: accountId, userId });
  if (!exists) throw httpError(400, `Unknown ${label}`);
}

// GET /api/transactions with filters:
//   dateFrom, dateTo, accountId, categoryId, type, minAmount, maxAmount,
//   search (merchant/note), source, splitParentId, page, limit
export const listTransactions = asyncHandler(async (req, res) => {
  const {
    dateFrom,
    dateTo,
    accountId,
    categoryId,
    type,
    minAmount,
    maxAmount,
    search,
    source,
    splitParentId,
    page = 1,
    limit = 50,
  } = req.query;

  const filter = { userId: req.user.id };

  // Split visibility rules:
  //  - fetching a parent's children: filter by splitParentId directly.
  //  - filtering by category: include children, EXCLUDE parents (parents carry
  //    no category; the money is categorized on the children).
  //  - default list: hide children (their parent carries the real movement).
  if (splitParentId) {
    filter.splitParentId = splitParentId;
  } else if (categoryId) {
    filter.isSplitParent = false;
  } else {
    filter.splitParentId = null;
  }

  if (accountId) filter.$or = [{ accountId }, { counterAccountId: accountId }];
  if (categoryId) filter.categoryId = categoryId;
  if (type) filter.type = type;
  if (source) filter.source = source;
  if (dateFrom || dateTo) {
    filter.date = {};
    if (dateFrom) filter.date.$gte = rangeStart(dateFrom);
    if (dateTo) filter.date.$lte = rangeEnd(dateTo); // inclusive of the end day
  }
  if (minAmount || maxAmount) {
    filter.amount = {};
    if (minAmount) filter.amount.$gte = toDecimal128(minAmount);
    if (maxAmount) filter.amount.$lte = toDecimal128(maxAmount);
  }
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = [{ $or: [{ merchant: rx }, { note: rx }] }];
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(200, Math.max(1, Number(limit)));

  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Transaction.countDocuments(filter),
  ]);

  res.json({ transactions: items, total, page: pageNum, limit: limitNum });
});

export const getTransaction = asyncHandler(async (req, res) => {
  const txn = await Transaction.findOne({ _id: req.params.id, userId: req.user.id });
  if (!txn) throw httpError(404, 'Transaction not found');
  const splits = txn.isSplitParent
    ? await Transaction.find({ userId: req.user.id, splitParentId: txn.id })
    : [];
  res.json({ ...txn.toJSON(), splits });
});

export const createTransaction = asyncHandler(async (req, res) => {
  const {
    accountId,
    type,
    amount,
    date,
    categoryId,
    note,
    merchant,
    source,
    externalRef,
    counterAccountId,
    tags,
    splits,
  } = req.body;

  await assertOwnedAccount(req.user.id, accountId);

  if (type === 'transfer') {
    if (!counterAccountId) throw httpError(400, 'transfer requires counterAccountId');
    if (counterAccountId === accountId) throw httpError(400, 'transfer accounts must differ');
    await assertOwnedAccount(req.user.id, counterAccountId, 'counterAccountId');
  }

  const base = {
    userId: req.user.id,
    accountId,
    type,
    amount,
    date: date ? new Date(date) : new Date(),
    note,
    merchant,
    source: source || 'manual',
    externalRef: externalRef || null,
    counterAccountId: type === 'transfer' ? counterAccountId : null,
    tags: tags || [],
  };

  try {
    // Split path: parent carries the full amount; children carry categories.
    if (Array.isArray(splits) && splits.length > 0) {
      if (type === 'transfer') throw httpError(400, 'transfers cannot be split');
      const splitTotal = sum(splits.map((s) => s.amount));
      if (!splitTotal.equals(toDecimal(amount))) {
        throw httpError(400, 'Split amounts must sum to the transaction amount');
      }
      const parent = await Transaction.create({ ...base, categoryId: null, isSplitParent: true });
      const children = await Transaction.insertMany(
        splits.map((s) => ({
          userId: req.user.id,
          accountId,
          type,
          amount: s.amount,
          date: base.date,
          categoryId: s.categoryId || null,
          note: s.note,
          merchant,
          source: base.source,
          splitParentId: parent.id,
        })),
      );
      return res.status(201).json({ ...parent.toJSON(), splits: children });
    }

    const txn = await Transaction.create({ ...base, categoryId: categoryId || null });
    return res.status(201).json(txn);
  } catch (err) {
    if (err.code === 11000) {
      throw httpError(409, `Duplicate transaction (externalRef "${externalRef}" already imported)`);
    }
    throw err;
  }
});

export const updateTransaction = asyncHandler(async (req, res) => {
  const txn = await Transaction.findOne({ _id: req.params.id, userId: req.user.id });
  if (!txn) throw httpError(404, 'Transaction not found');

  // Editing amount/category on a split-involved row would break the invariant
  // that children sum to the parent and that the parent stays uncategorized.
  // Delete and re-create the split to change it.
  const isSplitInvolved = txn.isSplitParent || txn.splitParentId;
  if (isSplitInvolved && ('amount' in req.body || 'categoryId' in req.body)) {
    throw httpError(400, 'Cannot edit amount/category on a split. Delete and re-create it.');
  }

  const updatable = ['amount', 'date', 'categoryId', 'note', 'merchant', 'tags'];
  for (const key of updatable) {
    if (key in req.body) txn[key] = req.body[key];
  }
  await txn.save();
  res.json(txn);
});

// Deleting a split parent removes its children too.
export const deleteTransaction = asyncHandler(async (req, res) => {
  const txn = await Transaction.findOne({ _id: req.params.id, userId: req.user.id });
  if (!txn) throw httpError(404, 'Transaction not found');
  if (txn.isSplitParent) {
    await Transaction.deleteMany({ userId: req.user.id, splitParentId: txn.id });
  }
  await txn.deleteOne();
  res.json({ ok: true });
});
