import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validation.middleware';
import { chatController } from './chat.controller';
import { conversationIdParamSchema, messagesQuerySchema } from './chat.validation';

export const chatRouter = Router();
chatRouter.use(requireAuth);
chatRouter.get('/:id', validateRequest({ params: conversationIdParamSchema }), chatController.getConversation);
chatRouter.get(
  '/:id/messages',
  validateRequest({ params: conversationIdParamSchema, query: messagesQuerySchema }),
  chatController.getMessages
);