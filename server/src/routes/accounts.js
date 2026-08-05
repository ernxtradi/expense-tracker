import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  listAccounts,
  getAccount,
  createAccount,
  updateAccount,
  deleteAccount,
} from '../controllers/accountsController.js';

const router = Router();
router.use(requireAuth);

router.get('/', listAccounts);
router.post('/', createAccount);
router.get('/:id', getAccount);
router.patch('/:id', updateAccount);
router.delete('/:id', deleteAccount);

export default router;
