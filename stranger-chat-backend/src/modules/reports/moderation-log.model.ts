import mongoose, { Document, Schema } from 'mongoose';

export type ModerationActorType = 'system' | 'moderator' | 'admin' | 'user';

export interface IModerationLog extends Document {
  actorType: ModerationActorType;
  actorId: string;
  targetGuestId: string;
  action: string;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: Date;
}

const moderationLogSchema = new Schema<IModerationLog>(
  {
    actorType: { type: String, enum: ['system', 'moderator', 'admin', 'user'], required: true },
    actorId: { type: String, required: true, index: true },
    targetGuestId: { type: String, required: true, index: true },
    action: { type: String, required: true, index: true, maxlength: 64 },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

moderationLogSchema.index({ targetGuestId: 1, createdAt: -1 });
moderationLogSchema.index({ createdAt: -1 });

export const ModerationLogModel = mongoose.model<IModerationLog>('ModerationLog', moderationLogSchema);