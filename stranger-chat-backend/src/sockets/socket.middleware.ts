import { Socket } from 'socket.io';
import { AuthenticatedUser } from '../shared/interfaces/express';
import { buildFingerprintHash } from '../shared/utils/crypto.util';
import { authService } from '../modules/auth/auth.service';
import { GuestSessionModel } from '../modules/auth/guest-session.model';

export interface AuthenticatedSocket extends Socket {
  data: {
    user: AuthenticatedUser;
  };
}

export async function socketAuthMiddleware(
  socket: Socket,
  next: (err?: Error) => void
): Promise<void> {
  try {
    const authToken =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '') ?? undefined);

    if (!authToken) {
      next(new Error('AUTH_REQUIRED'));
      return;
    }

    const payload = authService.verifyAccessToken(authToken);
    if (!payload.ageVerified) {
      next(new Error('AGE_ASSURANCE_REQUIRED'));
      return;
    }

    const session = await GuestSessionModel.findOne({
      sessionId: payload.sid,
      guestId: payload.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).lean();

    if (!session) {
      next(new Error('SESSION_REVOKED'));
      return;
    }

    const fingerprintHash = buildFingerprintHash(
      socket.handshake.address,
      socket.handshake.headers['user-agent']
    );
    await authService.assertNotBanned(payload.sub, fingerprintHash);

    socket.data.user = {
      guestId: payload.sub,
      sessionId: payload.sid,
      role: payload.role,
      ageVerified: payload.ageVerified,
      guidelinesVersion: payload.guidelinesVersion,
    };

    next();
  } catch (err) {
    next(new Error(err instanceof Error ? err.message : 'SOCKET_AUTH_FAILED'));
  }
}