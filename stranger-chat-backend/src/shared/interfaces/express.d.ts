export type UserRole = 'guest' | 'moderator' | 'admin';

export interface AuthenticatedUser {
  guestId: string;
  sessionId: string;
  role: UserRole;
  ageVerified: boolean;
  guidelinesVersion: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}