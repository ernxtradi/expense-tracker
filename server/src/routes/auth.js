import { Router } from 'express';
import {
  registerOptions,
  registerVerify,
  loginOptions,
  loginVerify,
  me,
  logout,
} from '../auth/webauthn.js';
import { requireAuth, optionalAuth } from '../middleware/requireAuth.js';

const router = Router();

router.post('/register/options', optionalAuth, registerOptions);
router.post('/register/verify', optionalAuth, registerVerify);
router.post('/login/options', loginOptions);
router.post('/login/verify', loginVerify);
router.get('/me', requireAuth, me);
router.post('/logout', logout);

export default router;
