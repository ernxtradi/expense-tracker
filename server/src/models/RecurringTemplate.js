// A template that auto-generates transactions on a schedule — primarily recurring
// income (e.g. monthly salary). recurringService (Phase 4) materializes real
// Transactions when `nextRunDate` is due and advances it by `frequency`.
import mongoose from 'mongoose';
import { FREQUENCIES } from '@finances/shared';
import { toDecimal128 } from '../utils/money.js';
import { serializePlugin } from './plugins.js';

const recurringTemplateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['income'], default: 'income' },
    name: { type: String, required: true, trim: true },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    amount: { type: mongoose.Schema.Types.Decimal128, required: true, set: toDecimal128 },
    frequency: { type: String, enum: FREQUENCIES, default: 'monthly' },
    nextRunDate: { type: Date, required: true },
    active: { type: Boolean, default: true },
    note: { type: String, trim: true },
  },
  { timestamps: true },
);

recurringTemplateSchema.plugin(serializePlugin);

export const RecurringTemplate = mongoose.model('RecurringTemplate', recurringTemplateSchema);
export default RecurringTemplate;
