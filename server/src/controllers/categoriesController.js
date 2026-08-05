import { Category } from '../models/Category.js';
import { Transaction } from '../models/Transaction.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../middleware/errorHandler.js';

// GET /api/categories?type=expense|income
export const listCategories = asyncHandler(async (req, res) => {
  const filter = { userId: req.user.id };
  if (req.query.type) filter.type = req.query.type;
  const categories = await Category.find(filter).sort({ type: 1, name: 1 });
  res.json({ categories });
});

export const createCategory = asyncHandler(async (req, res) => {
  const { name, type, parentCategoryId, color, icon } = req.body;
  const category = await Category.create({
    userId: req.user.id,
    name,
    type,
    parentCategoryId: parentCategoryId || null,
    color,
    icon,
  });
  res.status(201).json(category);
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ _id: req.params.id, userId: req.user.id });
  if (!category) throw httpError(404, 'Category not found');
  for (const key of ['name', 'color', 'icon', 'parentCategoryId']) {
    if (key in req.body) category[key] = req.body[key];
  }
  await category.save();
  res.json(category);
});

// Refuses to delete a category still referenced by transactions, to avoid
// orphaning history. Client should reassign first.
export const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ _id: req.params.id, userId: req.user.id });
  if (!category) throw httpError(404, 'Category not found');
  const inUse = await Transaction.countDocuments({ userId: req.user.id, categoryId: category.id });
  if (inUse > 0) {
    throw httpError(409, `Category is used by ${inUse} transaction(s). Reassign them first.`);
  }
  await category.deleteOne();
  res.json({ ok: true });
});
