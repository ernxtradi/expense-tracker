import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { exportTransactions, exportSummary } from '../controllers/exportController.js';

const router = Router();
router.use(requireAuth);

router.get('/transactions.csv', exportTransactions);
router.get('/summary.csv', exportSummary);

export default router;
