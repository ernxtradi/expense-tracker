// Holds a parsed statement pending user review before its rows become
// Transactions (Phase 3). Each row carries the normalized fields plus a proposed
// category and a dedup flag so the review UI can pre-select what to import.
import mongoose from 'mongoose';
import { IMPORT_BATCH_STATUSES, TRANSACTION_TYPES } from '@finances/shared';
import { toDecimal128 } from '../utils/money.js';
import { serializePlugin } from './plugins.js';

const importRowSchema = new mongoose.Schema(
  {
    date: { type: Date },
    type: { type: String, enum: TRANSACTION_TYPES },
    amount: { type: mongoose.Schema.Types.Decimal128, set: toDecimal128 },
    merchant: { type: String, trim: true },
    note: { type: String, trim: true },
    externalRef: { type: String },
    proposedCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    isDuplicate: { type: Boolean, default: false }, // matches an existing externalRef
    include: { type: Boolean, default: true }, // user's include/exclude choice
  },
  { _id: true },
);

const importBatchSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    source: { type: String, required: true }, // adapter key, e.g. "mpesa", "equity"
    fileName: { type: String },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    status: { type: String, enum: IMPORT_BATCH_STATUSES, default: 'pending', index: true },
    rows: { type: [importRowSchema], default: [] },
  },
  { timestamps: true },
);

importBatchSchema.plugin(serializePlugin);

export const ImportBatch = mongoose.model('ImportBatch', importBatchSchema);
export default ImportBatch;
