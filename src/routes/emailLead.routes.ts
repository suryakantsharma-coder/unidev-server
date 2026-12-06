import { Router } from 'express';
import { list, update, remove } from '../controllers/emailLead.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { requireAgent } from '../middlewares/rbac.middleware';

const router = Router();
router.use(authMiddleware, requireAgent);

router.get('/', list);          // ?status= ?search= ?page= ?limit=
router.patch('/:id', update);   // status, notes, nextFollowUpAt
router.delete('/:id', remove);  // hides the lead

export default router;
