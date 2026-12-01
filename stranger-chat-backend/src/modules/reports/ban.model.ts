import mongoose, { Document, Schema } from 'mongoose';

export type AppealStatus = 'none' | 'submitted' | 'approved' | 'rejected';

export interface IBanAppeal {
  status: AppealStatus;
  message: string | null;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  reviewedBy: string | null;
  reviewerNote: string | null;
}

export interface IBan extends Document {
  targetGuestId: string;
  fingerprintHash: string;
  type: 'temporary' | 'permanent';
  reason: string;
  issuedBy: string;
  active: boolean;
  expiresAt: Date | null;
  appeal: IBanAppeal;
  createdAt: Date;
  updatedAt: Date;
}

const banSchema = new Schema<IBan>(
  {
    targetGuestId: { type: String, required: true, index: true },
    fingerprintHash: { type: String, required: true, index: true },
    type: { type: String, enum: ['temporary', 'permanent'], required: true },
    reason: { type: String, required: true, maxlength: 500 },
    issuedBy: { type: String, required: true },
    active: { type: Boolean, default: true, index: true },
    expiresAt: { type: Date, default: null },
    appeal: {
      status: { type: String, enum: ['none', 'submitted', 'approved', 'rejected'], default: 'none' },
      message: { type: String, default: null, maxlength: 1000 },
      submittedAt: { type: Date, default: null },
      reviewedAt: { type: Date, default: null },
      reviewedBy: { type: String, default: null },
      reviewerNote: { type: String, default: null, maxlength: 500 },
    },
  },
  { timestamps: true, versionKey: false }
);

banSchema.index({ fingerprintHash: 1, active: 1, expiresAt: 1 });
banSchema.index({ targetGuestId: 1, active: 1, expiresAt: 1 });
banSchema.index({ 'appeal.status': 1, updatedAt: -1 });

export const BanModel = mongoose.model<IBan>('Ban', banSchema);