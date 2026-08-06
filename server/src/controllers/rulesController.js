// Auto-categorization rules (Phase 6). CRUD plus an "apply to existing" action
// that categorizes uncategorized transactions using the same proposer the import
// pipeline uses (user rules first, then the built-in keyword heuristic).
import mongoose from 'mongoose';
import { CategorizationRule } from '../models/CategorizationRule.js';
import { Category } from '../models/Category.js';
import { Transaction } from '../models/Transaction.js';
import { buildProposer } from '../services/categorize.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../middleware/errorHandler.js';

export const listRules = asyncHandler(async (req, res) => {
  const rules = await CategorizationRule.find({ userId: req.user.id }).sort({ priority: -1 });
  res.json({ rules });
});

export const createRule = asyncHandler(async (req, res) => {
  const { matchType, pattern, categoryId, priority } = req.body;
  if (!pattern || !categoryId) throw httpError(400, 'pattern and categoryId are required');
  if (!mongoose.isValidObjectId(categoryId) || !(await Category.exists({ _id: categoryId, userId: req.user.id }))) {
    throw httpError(400, 'Unknown category');
  }
  const rule = await CategorizationRule.create({
    userId: req.user.id,
    matchType: matchType || 'contains',
    pattern,
    categoryId,
    priority: priority || 0,
  });
  res.status(201).json(rule);
});

export const updateRule = asyncHandler(async (req, res) => {
  const rule = await CategorizationRule.findOne({ _id: req.params.id, userId: req.user.id });
  if (!rule) throw httpError(404, 'Rule not found');
  for (const key of ['matchType', 'pattern', 'categoryId', 'priority', 'active']) {
    if (key in req.body) rule[key] = req.body[key];
  }
  await rule.save();
  res.json(rule);
});

export const deleteRule = asyncHandler(async (req, res) => {
  const rule = await CategorizationRule.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
  if (!rule) throw httpError(404, 'Rule not found');
  res.json({ ok: true });
});

// Apply rules + keyword heuristic to still-uncategorized transactions.
export const applyRules = asyncHandler(async (req, res) => {
  const propose = await buildProposer(req.user.id);
  const txns = await Transaction.find({
    userId: req.user.id,
    categoryId: null,
    isSplitParent: false,
    type: { $in: ['income', 'expense'] },
  });
  let updated = 0;
  for (const t of txns) {
    const categoryId = propose({ merchant: t.merchant, note: t.note, type: t.type });
    if (categoryId) {
      t.categoryId = categoryId;
      await t.save();
      updated += 1;
    }
  }
  res.json({ updated, scanned: txns.length });
});
