import mongoose, { Document, Schema } from 'mongoose';

export interface IBlock extends Document {
  blockerId: string;
  blockedUserId: string;
  createdAt: Date;
}

const blockSchema = new Schema<IBlock>(
  {
    blockerId: { type: String, required: true, index: true },
    blockedUserId: { type: String, required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

blockSchema.index({ blockerId: 1, blockedUserId: 1 }, { unique: true });

export const BlockModel = mongoose.model<IBlock>('Block', blockSchema);