import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { getStatus, initiate, getPush, callback } from '../controllers/darajaController.js';

const router = Router();

// PUBLIC: Safaricom posts payment results here — no session. Correlated safely
// by CheckoutRequestID against a push we created.
router.post('/callback', callback);

// Authenticated app endpoints.
router.get('/status', requireAuth, getStatus);
router.post('/stk', requireAuth, initiate);
router.get('/stk/:id', requireAuth, getPush);

export default router;
