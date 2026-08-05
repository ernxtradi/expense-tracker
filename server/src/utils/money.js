// Money handling. Amounts are STORED as Mongoose Decimal128 (exact, no binary
// float error) but Decimal128 cannot do arithmetic in JS, so every calculation
// goes through decimal.js here. Never do `+`/`-` on raw amounts elsewhere.
import mongoose from 'mongoose';
import Decimal from 'decimal.js';
import { CURRENCY_DEFAULT } from '@finances/shared';

const { Decimal128 } = mongoose.Types;

// Accepts a number, string, Decimal, or Decimal128 and returns a decimal.js.
export function toDecimal(value) {
  if (value === null || value === undefined || value === '') return new Decimal(0);
  if (value instanceof Decimal) return value;
  // Decimal128 and numbers both stringify cleanly for decimal.js.
  return new Decimal(value.toString());
}

// Convert anything money-shaped into a Decimal128 for storage, rounded to 2dp.
export function toDecimal128(value) {
  return Decimal128.fromString(toDecimal(value).toFixed(2));
}

export function add(a, b) {
  return toDecimal(a).plus(toDecimal(b));
}

export function subtract(a, b) {
  return toDecimal(a).minus(toDecimal(b));
}

// Sum a list of money-shaped values, returning a decimal.js.
export function sum(values) {
  return values.reduce((acc, v) => acc.plus(toDecimal(v)), new Decimal(0));
}

// Plain number for JSON responses/charts (safe at KES magnitudes; storage stays exact).
export function toNumber(value) {
  return toDecimal(value).toNumber();
}

// "Ksh 1,234.50" — display only.
export function format(value, currency = CURRENCY_DEFAULT) {
  const n = toDecimal(value).toFixed(2);
  const [whole, frac] = n.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const prefix = currency === 'KES' ? 'Ksh' : currency;
  return `${prefix} ${grouped}.${frac}`;
}

export { Decimal };
