import mongoose, { Document, Schema } from 'mongoose';

export type ConversationMode = 'text' | 'video';
export type ConversationStatus = 'active' | 'ended' | 'terminated_by_moderation';

export interface IConversation extends Document {
  participants: string[];
  matchedInterests: string[];
  mode: ConversationMode;
  status: ConversationStatus;
  startedAt: Date;
  endedAt: Date | null;
  endedBy: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<IConversation>(
  {
    participants: {
      type: [String],
      required: true,
      validate: {
        validator: (arr: string[]) => arr.length === 2 && arr[0] !== arr[1],
        message: 'A conversation must have exactly two distinct participants',
      },
    },
    matchedInterests: { type: [String], default: [] },
    mode: { type: String, enum: ['text', 'video'], default: 'text' },
    status: {
      type: String,
      enum: ['active', 'ended', 'terminated_by_moderation'],
      default: 'active',
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    endedBy: { type: String, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false }
);

conversationSchema.index({ participants: 1, status: 1 });
conversationSchema.index({ status: 1, startedAt: -1 });
conversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const ConversationModel = mongoose.model<IConversation>('Conversation', conversationSchema);