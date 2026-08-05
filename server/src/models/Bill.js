// A recurring or one-off bill. When paid, `linkedTransactionId` points at the
// expense transaction that settled it. billService (Phase 4) advances
// `nextDueDate` and flips status upcoming -> overdue.
import mongoose from 'mongoose';
import { FREQUENCIES, BILL_STATUSES } from '@finances/shared';
import { toDecimal128 } from '../utils/money.js';
import { serializePlugin } from './plugins.js';

const billSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    amount: { type: mongoose.Schema.Types.Decimal128, required: true, set: toDecimal128 },
    dueDate: { type: Date, required: true },
    frequency: { type: String, enum: FREQUENCIES, default: 'monthly' },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    status: { type: String, enum: BILL_STATUSES, default: 'upcoming', index: true },
    autoGenerate: { type: Boolean, default: false },
    reminderDaysBefore: { type: Number, default: 3 },
    linkedTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
    nextDueDate: { type: Date },
  },
  { timestamps: true },
);

billSchema.plugin(serializePlugin);

export const Bill = mongoose.model('Bill', billSchema);
export default Bill;
