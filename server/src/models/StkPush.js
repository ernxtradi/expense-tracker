// Tracks an M-Pesa STK Push (Lipa na M-Pesa Online) the app initiated. The
// Daraja callback is unauthenticated, so this record is how we correlate an
// incoming result back to the user/account that started it (by CheckoutRequestID)
// and how we stay idempotent if Safaricom retries the callback.
import mongoose from 'mongoose';
import { toDecimal128 } from '../utils/money.js';
import { serializePlugin } from './plugins.js';

const stkPushSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    billId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', default: null },

    amount: { type: mongoose.Schema.Types.Decimal128, required: true, set: toDecimal128 },
    phone: { type: String, required: true },
    accountReference: { type: String },
    description: { type: String },

    merchantRequestId: { type: String },
    checkoutRequestId: { type: String, unique: true, sparse: true, index: true },

    status: {
      type: String,
      enum: ['pending', 'success', 'failed'],
      default: 'pending',
      index: true,
    },
    resultCode: { type: Number },
    resultDesc: { type: String },
    mpesaReceipt: { type: String },
    mpesaTransactionDate: { type: Date },
    transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
  },
  { timestamps: true },
);

stkPushSchema.plugin(serializePlugin);

export const StkPush = mongoose.model('StkPush', stkPushSchema);
export default StkPush;
