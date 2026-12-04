import { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.config';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { sendSuccess } from '../../shared/utils/api-response';
import { buildFingerprintHash } from '../../shared/utils/crypto.util';
import { getIO } from '../../sockets/socket.server';
import { authService } from './auth.service';

const REFRESH_COOKIE_NAME = 'sc_refresh';

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.IS_PROD,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/api/auth',
    maxAge: env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.IS_PROD,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/api/auth',
  });
}

export const authController = {
  async verifyAge(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fingerprintHash = buildFingerprintHash(req.ip, req.header('user-agent'));
      const result = await authService.verifyAgeAndGuidelines(req.body, fingerprintHash);
      sendSuccess(res, result, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async createGuest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userAgent = req.header('user-agent') || 'unknown';
      const fingerprintHash = buildFingerprintHash(req.ip, userAgent);
      const result = await authService.createGuestSession({
        ageAssuranceToken: req.body.ageAssuranceToken,
        nickname: req.body.nickname,
        interests: req.body.interests,
        language: req.body.language,
        fingerprintHash,
        userAgent,
      });
      setRefreshCookie(res, result.refreshToken);
      sendSuccess(res, { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user }, HTTP_STATUS.CREATED);
    } catch (err) {
      next(err);
    }
  },
  async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      const fingerprintHash = buildFingerprintHash(req.ip, req.header('user-agent'));
      const result = await authService.refreshSession(rawToken || '', fingerprintHash);
      setRefreshCookie(res, result.refreshToken);
      sendSuccess(res, { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user }, HTTP_STATUS.OK);
    } catch (err) {
      clearRefreshCookie(res);
      next(err);
    }
  },
  async getSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await authService.getActiveSession(req.user!.guestId, req.user!.sessionId);
      sendSuccess(res, data, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const guestId = req.user!.guestId;
      await authService.logoutSession(guestId, req.user!.sessionId);
      try {
        getIO().in(`user:${guestId}`).disconnectSockets(true);
      } catch {
        // Ignore in isolated HTTP tests
      }
      clearRefreshCookie(res);
      sendSuccess(res, { loggedOut: true }, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
};