import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  getDashboard,
  getTotals,
  getByCategory,
  getTrend,
  getReminders,
} from '../controllers/reportsController.js';

const router = Router();
router.use(requireAuth);

router.get('/dashboard', getDashboard);
router.get('/reminders', getReminders);
router.get('/totals', getTotals);
router.get('/by-category', getByCategory);
router.get('/trend', getTrend);

export default router;
