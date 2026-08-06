// CRUD for recurring income templates. Materialization into real transactions
// happens in recurringService (on read / on tick), not here.
import { RecurringTemplate } from '../models/RecurringTemplate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../middleware/errorHandler.js';

export const listRecurring = asyncHandler(async (req, res) => {
  const templates = await RecurringTemplate.find({ userId: req.user.id }).sort({ nextRunDate: 1 });
  res.json({ templates });
});

export const createRecurring = asyncHandler(async (req, res) => {
  const fields = ['name', 'accountId', 'categoryId', 'amount', 'frequency', 'nextRunDate', 'note'];
  const doc = { userId: req.user.id, kind: 'income' };
  for (const f of fields) if (f in req.body) doc[f] = req.body[f];
  if (!doc.nextRunDate) throw httpError(400, 'nextRunDate (first payment date) is required');
  const template = await RecurringTemplate.create(doc);
  res.status(201).json(template);
});

export const updateRecurring = asyncHandler(async (req, res) => {
  const template = await RecurringTemplate.findOne({ _id: req.params.id, userId: req.user.id });
  if (!template) throw httpError(404, 'Recurring template not found');
  const updatable = ['name', 'accountId', 'categoryId', 'amount', 'frequency', 'nextRunDate', 'active', 'note'];
  for (const key of updatable) if (key in req.body) template[key] = req.body[key];
  await template.save();
  res.json(template);
});

export const deleteRecurring = asyncHandler(async (req, res) => {
  const template = await RecurringTemplate.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
  if (!template) throw httpError(404, 'Recurring template not found');
  res.json({ ok: true });
});
