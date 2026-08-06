import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { listRules, createRule, updateRule, deleteRule, applyRules } from '../controllers/rulesController.js';

const router = Router();
router.use(requireAuth);

router.get('/', listRules);
router.post('/', createRule);
router.post('/apply', applyRules);
router.patch('/:id', updateRule);
router.delete('/:id', deleteRule);

export default router;
