import { Account } from '../models/Account.js';
import { Transaction } from '../models/Transaction.js';
import { accountsWithBalances, computeAccountBalance } from '../services/balanceService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../middleware/errorHandler.js';

// GET /api/accounts -> accounts with derived balances + total cash position.
export const listAccounts = asyncHandler(async (req, res) => {
  const result = await accountsWithBalances(req.user.id);
  res.json(result);
});

export const getAccount = asyncHandler(async (req, res) => {
  const account = await Account.findOne({ _id: req.params.id, userId: req.user.id });
  if (!account) throw httpError(404, 'Account not found');
  const balance = await computeAccountBalance(req.user.id, account.id);
  res.json({ ...account.toJSON(), balance: balance.toNumber() });
});

export const createAccount = asyncHandler(async (req, res) => {
  const { name, type, institution, currency, openingBalance, openingBalanceDate } = req.body;
  const account = await Account.create({
    userId: req.user.id,
    name,
    type,
    institution,
    currency,
    openingBalance,
    openingBalanceDate,
  });
  res.status(201).json(account);
});

export const updateAccount = asyncHandler(async (req, res) => {
  const updatable = ['name', 'type', 'institution', 'currency', 'openingBalance', 'openingBalanceDate', 'isArchived'];
  const account = await Account.findOne({ _id: req.params.id, userId: req.user.id });
  if (!account) throw httpError(404, 'Account not found');
  for (const key of updatable) {
    if (key in req.body) account[key] = req.body[key];
  }
  await account.save();
  res.json(account);
});

// DELETE refuses if the account still has transactions — archive it instead so
// history stays intact.
export const deleteAccount = asyncHandler(async (req, res) => {
  const account = await Account.findOne({ _id: req.params.id, userId: req.user.id });
  if (!account) throw httpError(404, 'Account not found');
  const txnCount = await Transaction.countDocuments({
    userId: req.user.id,
    $or: [{ accountId: account.id }, { counterAccountId: account.id }],
  });
  if (txnCount > 0) {
    throw httpError(409, `Account has ${txnCount} transaction(s). Archive it instead of deleting.`);
  }
  await account.deleteOne();
  res.json({ ok: true });
});
