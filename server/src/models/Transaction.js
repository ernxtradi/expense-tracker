// The core ledger entry. Every money movement — manual, imported, or from a
// Daraja callback — lands here in one shape.
//
// Types:
//   income   -> increases `accountId` balance
//   expense  -> decreases `accountId` balance
//   transfer -> moves from `accountId` to `counterAccountId`; excluded from
//               income/expense reports
//
// Splits: a parent transaction (isSplitParent=true) holds the full amount and is
// excluded from category rollups; its children carry splitParentId and the
// per-category amounts.
import mongoose from 'mongoose';
import { TRANSACTION_TYPES, TRANSACTION_SOURCES } from '@finances/shared';
import { toDecimal128 } from '../utils/money.js';
import { serializePlugin } from './plugins.js';

const transactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true, index: true },
    type: { type: String, enum: TRANSACTION_TYPES, required: true },
    amount: { type: mongoose.Schema.Types.Decimal128, required: true, set: toDecimal128 },
    date: { type: Date, required: true, default: Date.now, index: true },

    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    note: { type: String, trim: true },
    merchant: { type: String, trim: true }, // counterparty / payee

    source: { type: String, enum: TRANSACTION_SOURCES, default: 'manual' },
    externalRef: { type: String, default: null }, // e.g. M-Pesa code, for dedup

    // Transfers: the other account money moved to/from.
    counterAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', default: null },

    // Splits.
    splitParentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
    isSplitParent: { type: Boolean, default: false },

    tags: { type: [String], default: [] },
  },
  { timestamps: true },
);

// Dedup imported transactions by M-Pesa/bank ref, per user. Only enforced when
// externalRef is a real string (manual entries leave it null).
transactionSchema.index(
  { userId: 1, externalRef: 1 },
  { unique: true, partialFilterExpression: { externalRef: { $type: 'string' } } },
);

transactionSchema.index({ userId: 1, accountId: 1, date: -1 });

transactionSchema.plugin(serializePlugin);

export const Transaction = mongoose.model('Transaction', transactionSchema);
export default Transaction;
