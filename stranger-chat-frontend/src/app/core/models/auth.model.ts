export type UserRole = 'guest' | 'moderator' | 'admin';
export interface UserPrivacySettings {
  allowVideoCalls: boolean;
  showTypingIndicator: boolean;
  soundNotifications: boolean;
}
export interface GuestUser {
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
export interface AgeVerificationRequest {
  birthYear: number;
  birthMonth: number;
  birthDay: number;
  guidelinesAccepted: true;
  guidelinesVersion: string;
}
export interface AgeVerificationResponse {
  ageAssuranceToken: string;
  expiresAt: string;
  guidelinesVersion: string;
}
export interface CreateGuestRequest {
  ageAssuranceToken: string;
  nickname?: string;
  interests?: string[];
  language?: string;
}
export interface AuthSessionResponse {
  accessToken: string;
  expiresIn: string;
  user: GuestUser;
}