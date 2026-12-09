import { Router } from 'express';
import { publicKey, subscribe, unsubscribe, test } from '../controllers/push.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { requireAgent } from '../middlewares/rbac.middleware';

const router = Router();
router.use(authMiddleware, requireAgent);

router.get('/public-key', publicKey);
router.post('/subscribe', subscribe);
router.post('/unsubscribe', unsubscribe);
router.post('/test', test);

export default router;
