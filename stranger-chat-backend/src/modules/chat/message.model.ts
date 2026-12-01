import mongoose, { Document, Schema } from 'mongoose';

export type MessageType = 'text' | 'system';

export interface IMessage extends Document {
  conversationId: mongoose.Types.ObjectId;
  clientMessageId: string;
  senderId: string;
  content: string;
  messageType: MessageType;
  flagged: boolean;
  expiresAt: Date;
  createdAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    clientMessageId: { type: String, required: true, trim: true, maxlength: 64 },
    senderId: { type: String, required: true, trim: true },
    content: { type: String, required: true, minlength: 1, maxlength: 2000 },
    messageType: { type: String, enum: ['text', 'system'], default: 'text' },
    flagged: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

messageSchema.index({ conversationId: 1, createdAt: -1 });
messageSchema.index({ conversationId: 1, senderId: 1, clientMessageId: 1 }, { unique: true });
messageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const MessageModel = mongoose.model<IMessage>('Message', messageSchema);