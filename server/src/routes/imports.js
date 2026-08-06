import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  getSources,
  uploadStatement,
  uploadSms,
  getBatch,
  commitBatch,
  discardBatch,
} from '../controllers/importsController.js';

// In-memory upload; statements are small. 8MB ceiling guards against abuse.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

const router = Router();
router.use(requireAuth);

router.get('/sources', getSources);
router.post('/', upload.single('file'), uploadStatement);
router.post('/sms', uploadSms);
router.get('/:id', getBatch);
router.post('/:id/commit', commitBatch);
router.delete('/:id', discardBatch);

export default router;
