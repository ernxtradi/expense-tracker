// Enums and defaults shared between the client and server.
// Keep this the single source of truth for anything both sides must agree on.

export const CURRENCY_DEFAULT = 'KES';

export const ACCOUNT_TYPES = ['mpesa', 'bank', 'cash', 'sacco', 'savings'];

// A transaction is one of these. `transfer` moves money between two of the
// user's own accounts and is excluded from income/expense reporting.
export const TRANSACTION_TYPES = ['income', 'expense', 'transfer'];

// Where a transaction came from. Everything normalizes to the same schema.
export const TRANSACTION_SOURCES = ['manual', 'daraja', 'statement-import', 'sms'];

export const CATEGORY_TYPES = ['income', 'expense'];

export const FREQUENCIES = ['once', 'weekly', 'monthly', 'quarterly', 'yearly'];

export const BILL_STATUSES = ['upcoming', 'paid', 'overdue'];

export const LOAN_DIRECTIONS = ['owed-by-me', 'owed-to-me'];

// Common Kenyan loan sources, plus generic fallbacks.
export const LOAN_SOURCES = [
  'mshwari',
  'kcb-mpesa',
  'fuliza',
  'tala',
  'branch',
  'bank',
  'sacco',
  'personal',
  'other',
];

export const LOAN_INTEREST_TYPES = ['flat', 'reducing'];

export const LOAN_STATUSES = ['active', 'paid', 'defaulted'];

export const IMPORT_BATCH_STATUSES = ['pending', 'confirmed', 'discarded'];

export const CATEGORIZATION_MATCH_TYPES = ['contains', 'regex'];

// Seeded on first run. `type` distinguishes income vs expense categories.
// `color` feeds the dashboard charts (see client dataviz palette).
export const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Food', color: '#e07a5f' },
  { name: 'Transport', color: '#3d84a8' },
  { name: 'Rent', color: '#8367c7' },
  { name: 'Utilities', color: '#2a9d8f' },
  { name: 'Airtime/Data', color: '#43aa8b' },
  { name: 'Entertainment', color: '#f4a261' },
  { name: 'Health', color: '#e76f51' },
  { name: 'Shopping', color: '#577590' },
  { name: 'Family/Send Money', color: '#b5838d' },
  { name: 'Other', color: '#8d99ae' },
];

export const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Salary', color: '#2a9d8f' },
  { name: 'Freelance', color: '#3d84a8' },
  { name: 'Business', color: '#8367c7' },
  { name: 'Gift', color: '#f4a261' },
  { name: 'Other', color: '#8d99ae' },
];
