import { ImportBatch } from '../models/ImportBatch.js';
import { createImportBatch, createSmsImportBatch, commitImportBatch } from '../services/importService.js';
import { listAdapters } from '../importers/registry.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../middleware/errorHandler.js';

export const getSources = asyncHandler(async (req, res) => {
  res.json({ sources: listAdapters() });
});

// Multipart: file + source + accountId. Parses and stages a pending batch.
export const uploadStatement = asyncHandler(async (req, res) => {
  const { source, accountId } = req.body;
  if (!req.file) throw httpError(400, 'No file uploaded');
  if (!source || !accountId) throw httpError(400, 'source and accountId are required');

  const batch = await createImportBatch(req.user.id, {
    source,
    accountId,
    buffer: req.file.buffer,
    fileName: req.file.originalname,
  });
  res.status(201).json({ batch });
});

// POST /api/imports/sms — stage pasted M-Pesa SMS text (optional/heuristic).
export const uploadSms = asyncHandler(async (req, res) => {
  const { text, accountId } = req.body;
  if (!text || !accountId) throw httpError(400, 'text and accountId are required');
  const batch = await createSmsImportBatch(req.user.id, { text, accountId });
  res.status(201).json({ batch });
});

export const getBatch = asyncHandler(async (req, res) => {
  const batch = await ImportBatch.findOne({ _id: req.params.id, userId: req.user.id });
  if (!batch) throw httpError(404, 'Import batch not found');
  res.json({ batch });
});

export const commitBatch = asyncHandler(async (req, res) => {
  const result = await commitImportBatch(req.user.id, req.params.id, req.body.decisions);
  res.json(result);
});

export const discardBatch = asyncHandler(async (req, res) => {
  const batch = await ImportBatch.findOne({ _id: req.params.id, userId: req.user.id });
  if (!batch) throw httpError(404, 'Import batch not found');
  batch.status = 'discarded';
  await batch.save();
  res.json({ ok: true });
});
