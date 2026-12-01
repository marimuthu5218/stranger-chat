import mongoose, { Document, Schema } from 'mongoose';
import { UserRole } from '../../shared/interfaces/express';

export type UserStatus = 'online' | 'waiting' | 'in_chat' | 'offline' | 'suspended' | 'banned';

export interface UserPrivacySettings {
  allowVideoCalls: boolean;
  showTypingIndicator: boolean;
  soundNotifications: boolean;
}

export interface IUser extends Document {
  guestId: string;
  nickname: string;
  avatarSeed: string;
  interests: string[];
  language: string;
  privacySettings: UserPrivacySettings;
  role: UserRole;
  status: UserStatus;
  ageAssuranceRecordId: mongoose.Types.ObjectId;
  guidelinesVersion: string;
  strikeCount: number;
  fingerprintHash: string;
  lastSeen: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    guestId: { type: String, required: true, unique: true, index: true, trim: true },
    nickname: { type: String, required: true, trim: true, minlength: 2, maxlength: 24 },
    avatarSeed: { type: String, required: true, trim: true, maxlength: 64 },
    interests: {
      type: [String],
      default: [],
      validate: {
        validator: (arr: string[]) => arr.length <= 10,
        message: 'A maximum of 10 interests is allowed',
      },
    },
    language: { type: String, default: 'en', trim: true, lowercase: true, maxlength: 10 },
    privacySettings: {
      allowVideoCalls: { type: Boolean, default: true },
      showTypingIndicator: { type: Boolean, default: true },
      soundNotifications: { type: Boolean, default: true },
    },
    role: { type: String, enum: ['guest', 'moderator', 'admin'], default: 'guest', index: true },
    status: {
      type: String,
      enum: ['online', 'waiting', 'in_chat', 'offline', 'suspended', 'banned'],
      default: 'online',
      index: true,
    },
    ageAssuranceRecordId: { type: Schema.Types.ObjectId, ref: 'AgeAssuranceRecord', required: true },
    guidelinesVersion: { type: String, required: true, trim: true },
    strikeCount: { type: Number, default: 0, min: 0 },
    fingerprintHash: { type: String, required: true, index: true },
    lastSeen: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true, versionKey: false }
);

userSchema.index({ status: 1, lastSeen: -1 });

export const UserModel = mongoose.model<IUser>('User', userSchema);