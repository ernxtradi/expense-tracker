// A loan owed by me or to me. `schedule` is the generated amortization plan
// (loanService, Phase 4); `repayments` link actual transactions that pay it
// down. `outstandingBalance` is recomputed as repayments are logged.
import mongoose from 'mongoose';
import {
  LOAN_DIRECTIONS,
  LOAN_SOURCES,
  LOAN_INTEREST_TYPES,
  LOAN_STATUSES,
} from '@finances/shared';
import { toDecimal128 } from '../utils/money.js';
import { serializePlugin } from './plugins.js';

const scheduleItemSchema = new mongoose.Schema(
  {
    dueDate: { type: Date, required: true },
    amount: { type: mongoose.Schema.Types.Decimal128, set: toDecimal128 },
    principalPortion: { type: mongoose.Schema.Types.Decimal128, set: toDecimal128 },
    interestPortion: { type: mongoose.Schema.Types.Decimal128, set: toDecimal128 },
    paid: { type: Boolean, default: false },
  },
  { _id: false },
);

const repaymentSchema = new mongoose.Schema(
  {
    transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' },
    amount: { type: mongoose.Schema.Types.Decimal128, set: toDecimal128 },
    date: { type: Date, default: Date.now },
    note: { type: String, trim: true },
  },
  { _id: false },
);

const loanSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    direction: { type: String, enum: LOAN_DIRECTIONS, required: true },
    counterparty: { type: String, required: true, trim: true },
    source: { type: String, enum: LOAN_SOURCES, default: 'personal' },
    principal: { type: mongoose.Schema.Types.Decimal128, required: true, set: toDecimal128 },
    interestRate: { type: Number, default: 0 }, // annual %, optional
    interestType: { type: String, enum: LOAN_INTEREST_TYPES, default: 'reducing' },
    startDate: { type: Date, default: Date.now },
    dueDate: { type: Date },
    termMonths: { type: Number },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' }, // disbursed to / from
    schedule: { type: [scheduleItemSchema], default: [] },
    repayments: { type: [repaymentSchema], default: [] },
    outstandingBalance: { type: mongoose.Schema.Types.Decimal128, set: toDecimal128 },
    status: { type: String, enum: LOAN_STATUSES, default: 'active', index: true },
    note: { type: String, trim: true },
  },
  { timestamps: true },
);

loanSchema.plugin(serializePlugin);

export const Loan = mongoose.model('Loan', loanSchema);
export default Loan;
