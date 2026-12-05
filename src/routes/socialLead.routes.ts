import { Router } from 'express';
import { list, create, update, chat, remove } from '../controllers/socialLead.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { requireAgent } from '../middlewares/rbac.middleware';

const router = Router();

router.use(authMiddleware, requireAgent);

router.get('/', list);                              // ?platform= ?status= ?search= ?page= ?limit=
router.post('/', create);                           // add an X / LinkedIn / other lead by hand
router.patch('/:platform/:externalId', update);     // status, notes, nextFollowUpAt
router.post('/:platform/:externalId/chat', chat);    // AI chat: tone, format, messages
router.delete('/:platform/:externalId', remove);     // hides the lead from lists and reports

export default router;
