import { UserRole } from '../../shared/interfaces/express';
import { UserPrivacySettings } from '../users/user.model';

export interface AgeVerificationInput {
  birthYear: number;
  birthMonth: number;
  birthDay: number;
  guidelinesAccepted: boolean;
  guidelinesVersion: string;
  providerToken?: string;
}

export interface AgeAssuranceEvaluation {
  isAdult: boolean;
  method: 'dob_attestation' | 'third_party_provider';
  providerName: string;
  reason?: string;
}

export interface AgeAssuranceProvider {
  evaluate(input: AgeVerificationInput, referenceDate?: Date): Promise<AgeAssuranceEvaluation>;
}

export interface AgeAssuranceTokenPayload {
  type: 'age_assurance';
  verificationId: string;
  recordId: string;
  guidelinesVersion: string;
  fingerprintHash: string;
}

export interface AccessTokenPayload {
  type: 'access';
  sub: string;
  sid: string;
  role: UserRole;
  ageVerified: boolean;
  guidelinesVersion: string;
}

export interface RefreshTokenPayload {
  type: 'refresh';
  sub: string;
  sid: string;
  fid: string;
  jti: string;
}

export interface GuestPublicProfile {
  guestId: string;
  nickname: string;
  avatarSeed: string;
  interests: string[];
  language: string;
  privacySettings: UserPrivacySettings;
  role: UserRole;
  guidelinesVersion: string;
  createdAt: string;
}

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: GuestPublicProfile;
}