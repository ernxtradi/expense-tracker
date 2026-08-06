import {
  dashboardSummary,
  incomeExpenseTotals,
  byCategory,
  monthlyTrend,
} from '../services/reportsService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getDashboard = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  res.json(await dashboardSummary(req.user.id, { from, to }));
});

export const getTotals = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  res.json(await incomeExpenseTotals(req.user.id, { from, to }));
});

export const getByCategory = asyncHandler(async (req, res) => {
  const { type, from, to } = req.query;
  res.json({ categories: await byCategory(req.user.id, { type, from, to }) });
});

export const getTrend = asyncHandler(async (req, res) => {
  const { months, accountId } = req.query;
  res.json({ trend: await monthlyTrend(req.user.id, { months: Number(months) || 6, accountId }) });
});
