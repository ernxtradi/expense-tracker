// A place money lives: M-Pesa, a bank account, cash, or a SACCO/savings pot.
// The live balance is DERIVED (openingBalance + sum of transactions) by
// balanceService — it is never stored here, so it can't drift.
import mongoose from 'mongoose';
import { ACCOUNT_TYPES, CURRENCY_DEFAULT } from '@finances/shared';
import { toDecimal128 } from '../utils/money.js';
import { serializePlugin } from './plugins.js';

const accountSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ACCOUNT_TYPES, required: true },
    institution: { type: String, trim: true }, // e.g. "Equity", "KCB"
    currency: { type: String, default: CURRENCY_DEFAULT, uppercase: true },
    openingBalance: { type: mongoose.Schema.Types.Decimal128, default: 0, set: toDecimal128 },
    openingBalanceDate: { type: Date, default: Date.now },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true },
);

accountSchema.plugin(serializePlugin);

export const Account = mongoose.model('Account', accountSchema);
export default Account;
