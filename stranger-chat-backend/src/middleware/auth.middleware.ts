import { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS } from '../shared/constants/http-status';
import { AppError } from '../shared/errors/app-error';
import { UserRole } from '../shared/interfaces/express';
import { buildFingerprintHash } from '../shared/utils/crypto.util';
import { GuestSessionModel } from '../modules/auth/guest-session.model';
import { authService } from '../modules/auth/auth.service';

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token required', HTTP_STATUS.UNAUTHORIZED, 'AUTH_REQUIRED');
    }

    const token = authHeader.slice(7).trim();
    const payload = authService.verifyAccessToken(token);

    if (!payload.ageVerified) {
      throw new AppError('18+ age verification is required', HTTP_STATUS.FORBIDDEN, 'AGE_ASSURANCE_REQUIRED');
    }

    const session = await GuestSessionModel.findOne({
      sessionId: payload.sid,
      guestId: payload.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).lean();

    if (!session) {
      throw new AppError('Session has been revoked or expired', HTTP_STATUS.UNAUTHORIZED, 'SESSION_REVOKED');
    }

    const fingerprintHash = buildFingerprintHash(req.ip, req.header('user-agent'));
    await authService.assertNotBanned(payload.sub, fingerprintHash);

    req.user = {
      guestId: payload.sub,
      sessionId: payload.sid,
      role: payload.role,
      ageVerified: payload.ageVerified,
      guidelinesVersion: payload.guidelinesVersion,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED, 'AUTH_REQUIRED'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          'You do not have permission to access this resource',
          HTTP_STATUS.FORBIDDEN,
          'INSUFFICIENT_ROLE'
        )
      );
      return;
    }
    next();
  };
}