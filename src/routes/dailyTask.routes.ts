import { Router } from 'express';
import { list, history, create, update, remove } from '../controllers/dailyTask.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { requireAgent } from '../middlewares/rbac.middleware';

const router = Router();

router.use(authMiddleware, requireAgent);

router.get('/', list);          // ?date=YYYY-MM-DD
router.get('/history', history); // ?to=YYYY-MM-DD
router.post('/', create);
router.patch('/:id', update);
router.delete('/:id', remove);

export default router;
