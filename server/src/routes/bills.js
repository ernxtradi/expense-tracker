import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  listBills,
  createBill,
  updateBill,
  deleteBill,
  payBill,
} from '../controllers/billsController.js';

const router = Router();
router.use(requireAuth);

router.get('/', listBills);
router.post('/', createBill);
router.patch('/:id', updateBill);
router.delete('/:id', deleteBill);
router.post('/:id/pay', payBill);

export default router;
