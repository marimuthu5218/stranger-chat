import mongoose, { Document, Schema } from 'mongoose';

export interface IAgeAssuranceRecord extends Document {
  verificationId: string;
  method: 'dob_attestation' | 'third_party_provider';
  providerName: string;
  isAdult: boolean;
  guidelinesVersion: string;
  guidelinesAcceptedAt: Date;
  fingerprintHash: string;
  consumedByGuestId: string | null;
  expiresAt: Date;
  createdAt: Date;
}

const ageAssuranceSchema = new Schema<IAgeAssuranceRecord>(
  {
    verificationId: { type: String, required: true, unique: true, index: true },
    method: { type: String, enum: ['dob_attestation', 'third_party_provider'], required: true },
    providerName: { type: String, required: true, trim: true },
    isAdult: { type: Boolean, required: true },
    guidelinesVersion: { type: String, required: true },
    guidelinesAcceptedAt: { type: Date, required: true },
    fingerprintHash: { type: String, required: true, index: true },
    consumedByGuestId: { type: String, default: null, index: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

ageAssuranceSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { consumedByGuestId: null } }
);

export const AgeAssuranceRecordModel = mongoose.model<IAgeAssuranceRecord>(
  'AgeAssuranceRecord',
  ageAssuranceSchema
);