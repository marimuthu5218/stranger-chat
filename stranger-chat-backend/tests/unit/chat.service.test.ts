import mongoose from 'mongoose';
import { chatService } from '../../src/modules/chat/chat.service';
import { ConversationModel } from '../../src/modules/chat/conversation.model';

describe('Chat Service Authorization', () => {
  it('rejects non-participants with 403', async () => {
    const convId = new mongoose.Types.ObjectId().toString();
    jest.spyOn(ConversationModel, 'findById').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(convId),
      participants: ['gst_alice', 'gst_bob'],
      status: 'active',
    } as never);

    await expect(chatService.assertParticipant(convId, 'gst_intruder', true)).rejects.toMatchObject({
      statusCode: 403,
      code: 'CONVERSATION_FORBIDDEN',
    });
  });

  it('rejects sending into an ended conversation with 409', async () => {
    const convId = new mongoose.Types.ObjectId().toString();
    jest.spyOn(ConversationModel, 'findById').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(convId),
      participants: ['gst_alice', 'gst_bob'],
      status: 'ended',
    } as never);

    await expect(chatService.assertParticipant(convId, 'gst_alice', true)).rejects.toMatchObject({
      statusCode: 409,
      code: 'CONVERSATION_ENDED',
    });
  });
});