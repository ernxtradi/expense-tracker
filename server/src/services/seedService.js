// Seeds a new user's default income/expense categories on first registration.
// Idempotent: skips categories that already exist (unique index also guards).
import { Category } from '../models/Category.js';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '@finances/shared';

export async function seedDefaultCategories(userId) {
  const existing = await Category.countDocuments({ userId });
  if (existing > 0) return 0;

  const docs = [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c, type: 'expense' })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({ ...c, type: 'income' })),
  ].map((c) => ({ ...c, userId, isDefault: true, parentCategoryId: null }));

  const created = await Category.insertMany(docs, { ordered: false });
  return created.length;
}

export default seedDefaultCategories;
