import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  listLoans,
  getLoan,
  createLoan,
  updateLoan,
  deleteLoan,
  addRepayment,
  regenerateSchedule,
} from '../controllers/loansController.js';

const router = Router();
router.use(requireAuth);

router.get('/', listLoans);
router.post('/', createLoan);
router.get('/:id', getLoan);
router.patch('/:id', updateLoan);
router.delete('/:id', deleteLoan);
router.post('/:id/repayments', addRepayment);
router.post('/:id/schedule', regenerateSchedule);

export default router;
