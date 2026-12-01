import mongoose, { Document, Schema } from 'mongoose';

export interface IGuestSession extends Document {
  sessionId: string;
  guestId: string;
  tokenFamilyId: string;
  refreshTokenHash: string;
  userAgentHash: string;
  fingerprintHash: string;
  revokedAt: Date | null;
  revokedReason: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const guestSessionSchema = new Schema<IGuestSession>(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    guestId: { type: String, required: true, index: true },
    tokenFamilyId: { type: String, required: true, index: true },
    refreshTokenHash: { type: String, required: true, index: true },
    userAgentHash: { type: String, required: true },
    fingerprintHash: { type: String, required: true },
    revokedAt: { type: Date, default: null },
    revokedReason: { type: String, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false }
);

guestSessionSchema.index({ guestId: 1, revokedAt: 1 });
guestSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const GuestSessionModel = mongoose.model<IGuestSession>('GuestSession', guestSessionSchema);