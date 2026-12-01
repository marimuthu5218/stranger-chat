import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env.config';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { AppError } from '../../shared/errors/app-error';
import { generateRandomToken, sha256 } from '../../shared/utils/crypto.util';
import { logger } from '../../shared/utils/logger';
import { IUser, UserModel } from '../users/user.model';
import { BanModel } from '../reports/ban.model';
import { AgeAssuranceRecordModel } from './age-assurance.model';
import { GuestSessionModel } from './guest-session.model';
import { defaultAgeAssuranceProvider } from './age-assurance.provider';
import {
  AccessTokenPayload,
  AgeAssuranceProvider,
  AgeAssuranceTokenPayload,
  AgeVerificationInput,
  AuthSessionResult,
  GuestPublicProfile,
  RefreshTokenPayload,
} from './auth.types';

const NICKNAME_ADJECTIVES = ['Cosmic', 'Velvet', 'Quiet', 'Solar', 'Nebula', 'Cobalt', 'Drift', 'Pixel', 'Echo', 'Nova'];
const NICKNAME_NOUNS = ['Traveler', 'Voyager', 'Signal', 'Horizon', 'Comet', 'Nomad', 'Spark', 'Beacon', 'Orbit', 'Pulse'];

function generateDefaultNickname(): string {
  const adj = NICKNAME_ADJECTIVES[Math.floor(Math.random() * NICKNAME_ADJECTIVES.length)];
  const noun = NICKNAME_NOUNS[Math.floor(Math.random() * NICKNAME_NOUNS.length)];
  const digits = Math.floor(100 + Math.random() * 900);
  return `${adj}${noun}${digits}`;
}

export function toPublicProfile(user: IUser): GuestPublicProfile {
  return {
    guestId: user.guestId,
    nickname: user.nickname,
    avatarSeed: user.avatarSeed,
    interests: user.interests,
    language: user.language,
    privacySettings: user.privacySettings,
    role: user.role,
    guidelinesVersion: user.guidelinesVersion,
    createdAt: user.createdAt.toISOString(),
  };
}

export class AuthService {
  constructor(private readonly ageProvider: AgeAssuranceProvider = defaultAgeAssuranceProvider) {}

  async verifyAgeAndGuidelines(
    input: AgeVerificationInput,
    fingerprintHash: string
  ): Promise<{ ageAssuranceToken: string; expiresAt: string; guidelinesVersion: string }> {
    await this.assertNotBanned(undefined, fingerprintHash);
    const evaluation = await this.ageProvider.evaluate(input);

    if (!evaluation.isAdult) {
      throw new AppError(
        evaluation.reason || 'You must be 18 or older to use StrangerChat',
        HTTP_STATUS.FORBIDDEN,
        'UNDERAGE_ACCESS_DENIED'
      );
    }

    const verificationId = `age_${uuidv4()}`;
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const record = await AgeAssuranceRecordModel.create({
      verificationId,
      method: evaluation.method,
      providerName: evaluation.providerName,
      isAdult: true,
      guidelinesVersion: env.COMMUNITY_GUIDELINES_VERSION,
      guidelinesAcceptedAt: new Date(),
      fingerprintHash,
      consumedByGuestId: null,
      expiresAt,
    });

    const payload: AgeAssuranceTokenPayload = {
      type: 'age_assurance',
      verificationId,
      recordId: record._id.toString(),
      guidelinesVersion: env.COMMUNITY_GUIDELINES_VERSION,
      fingerprintHash,
    };

    const ageAssuranceToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: '10m' });
    return {
      ageAssuranceToken,
      expiresAt: expiresAt.toISOString(),
      guidelinesVersion: env.COMMUNITY_GUIDELINES_VERSION,
    };
  }

  async createGuestSession(params: {
    ageAssuranceToken: string;
    nickname?: string;
    interests: string[];
    language: string;
    fingerprintHash: string;
    userAgent: string;
  }): Promise<AuthSessionResult> {
    await this.assertNotBanned(undefined, params.fingerprintHash);

    let decoded: AgeAssuranceTokenPayload;
    try {
      decoded = jwt.verify(params.ageAssuranceToken, env.JWT_ACCESS_SECRET) as AgeAssuranceTokenPayload;
    } catch {
      throw new AppError('Age assurance verification expired or invalid.', HTTP_STATUS.FORBIDDEN, 'AGE_ASSURANCE_REQUIRED');
    }

    if (decoded.type !== 'age_assurance' || decoded.fingerprintHash !== params.fingerprintHash) {
      throw new AppError('Invalid age assurance token context', HTTP_STATUS.FORBIDDEN, 'AGE_ASSURANCE_INVALID');
    }

    const guestId = `gst_${uuidv4()}`;
    const assuranceRecord = await AgeAssuranceRecordModel.findOneAndUpdate(
      {
        _id: decoded.recordId,
        verificationId: decoded.verificationId,
        isAdult: true,
        consumedByGuestId: null,
        expiresAt: { $gt: new Date() },
      },
      { $set: { consumedByGuestId: guestId } },
      { new: true }
    );

    if (!assuranceRecord) {
      throw new AppError('Age assurance token already used or expired', HTTP_STATUS.FORBIDDEN, 'AGE_ASSURANCE_EXPIRED');
    }

    const user = await UserModel.create({
      guestId,
      nickname: params.nickname || generateDefaultNickname(),
      avatarSeed: generateRandomToken(8),
      interests: Array.from(new Set(params.interests)).slice(0, 10),
      language: params.language,
      role: 'guest',
      status: 'online',
      ageAssuranceRecordId: assuranceRecord._id,
      guidelinesVersion: assuranceRecord.guidelinesVersion,
      fingerprintHash: params.fingerprintHash,
      lastSeen: new Date(),
    });

    const sessionId = `ses_${uuidv4()}`;
    const tokenFamilyId = `fam_${uuidv4()}`;
    const tokens = this.issueTokenPair(user, sessionId, tokenFamilyId);

    await GuestSessionModel.create({
      sessionId,
      guestId: user.guestId,
      tokenFamilyId,
      refreshTokenHash: sha256(tokens.refreshToken),
      userAgentHash: sha256(params.userAgent),
      fingerprintHash: params.fingerprintHash,
      expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
    });

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: env.JWT_ACCESS_TTL,
      user: toPublicProfile(user),
    };
  }

  async refreshSession(rawRefreshToken: string, fingerprintHash: string): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new AppError('Refresh token missing', HTTP_STATUS.UNAUTHORIZED, 'REFRESH_TOKEN_MISSING');
    }

    let decoded: RefreshTokenPayload;
    try {
      decoded = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
    } catch {
      throw new AppError('Invalid or expired refresh token', HTTP_STATUS.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN');
    }

    if (decoded.type !== 'refresh') {
      throw new AppError('Invalid token type', HTTP_STATUS.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN');
    }

    const incomingHash = sha256(rawRefreshToken);
    const session = await GuestSessionModel.findOne({ sessionId: decoded.sid });

    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      throw new AppError('Session is no longer active', HTTP_STATUS.UNAUTHORIZED, 'SESSION_REVOKED');
    }

    if (session.refreshTokenHash !== incomingHash) {
      await GuestSessionModel.updateMany(
        { tokenFamilyId: session.tokenFamilyId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'refresh_token_reuse_detected' } }
      );
      logger.warn({ guestId: session.guestId }, 'Refresh token reuse detected; revoked family');
      throw new AppError('Session security violation detected.', HTTP_STATUS.UNAUTHORIZED, 'TOKEN_REUSE_DETECTED');
    }

    await this.assertNotBanned(session.guestId, fingerprintHash);
    const user = await UserModel.findOne({ guestId: session.guestId });
    if (!user || user.status === 'banned' || user.status === 'suspended') {
      throw new AppError('Account is not active', HTTP_STATUS.FORBIDDEN, 'ACCOUNT_RESTRICTED');
    }

    const tokens = this.issueTokenPair(user, session.sessionId, session.tokenFamilyId);
    session.refreshTokenHash = sha256(tokens.refreshToken);
    session.expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
    await session.save();

    user.lastSeen = new Date();
    await user.save();

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: env.JWT_ACCESS_TTL,
      user: toPublicProfile(user),
    };
  }

  async getActiveSession(guestId: string, sessionId: string) {
    const [user, session] = await Promise.all([
      UserModel.findOne({ guestId }),
      GuestSessionModel.findOne({ sessionId, guestId, revokedAt: null }),
    ]);
    if (!user || !session || session.expiresAt <= new Date()) {
      throw new AppError('Session expired', HTTP_STATUS.UNAUTHORIZED, 'SESSION_EXPIRED');
    }
    return {
      sessionId: session.sessionId,
      expiresAt: session.expiresAt.toISOString(),
      user: toPublicProfile(user),
    };
  }

  async logoutSession(guestId: string, sessionId: string): Promise<void> {
    await GuestSessionModel.updateOne(
      { sessionId, guestId, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'user_logout' } }
    );
    await UserModel.updateOne({ guestId }, { $set: { status: 'offline', lastSeen: new Date() } });
  }

  async assertNotBanned(guestId?: string, fingerprintHash?: string): Promise<void> {
    const now = new Date();
    const matchClauses: Array<Record<string, unknown>> = [];
    if (guestId) matchClauses.push({ targetGuestId: guestId });
    if (fingerprintHash) matchClauses.push({ fingerprintHash });
    if (matchClauses.length === 0) return;

    const activeBan = await BanModel.findOne({
      active: true,
      $or: matchClauses,
      $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }],
    }).lean();

    if (activeBan) {
      throw new AppError(
        activeBan.type === 'permanent'
          ? 'Access permanently suspended for Community Guidelines violations.'
          : 'Access temporarily suspended. You may submit an appeal.',
        HTTP_STATUS.FORBIDDEN,
        activeBan.type === 'permanent' ? 'PERMANENT_BAN' : 'TEMPORARY_SUSPENSION',
        [{ field: 'banId', message: activeBan._id.toString() }]
      );
    }
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    try {
      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
      if (payload.type !== 'access' || !payload.sub || !payload.sid) throw new Error('Malformed');
      return payload;
    } catch {
      throw new AppError('Invalid or expired access token', HTTP_STATUS.UNAUTHORIZED, 'TOKEN_EXPIRED');
    }
  }

  private issueTokenPair(user: IUser, sessionId: string, tokenFamilyId: string) {
    const accessPayload: AccessTokenPayload = {
      type: 'access',
      sub: user.guestId,
      sid: sessionId,
      role: user.role,
      ageVerified: true,
      guidelinesVersion: user.guidelinesVersion,
    };
    const refreshPayload: RefreshTokenPayload = {
      type: 'refresh',
      sub: user.guestId,
      sid: sessionId,
      fid: tokenFamilyId,
      jti: uuidv4(),
    };
    const accessToken = jwt.sign(accessPayload, env.JWT_ACCESS_SECRET, {
      expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'],
    });
    const refreshToken = jwt.sign(refreshPayload, env.JWT_REFRESH_SECRET, {
      expiresIn: `${env.JWT_REFRESH_TTL_DAYS}d` as jwt.SignOptions['expiresIn'],
    });
    return { accessToken, refreshToken };
  }
}

export const authService = new AuthService();