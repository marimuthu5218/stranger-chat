import jwt from 'jsonwebtoken';
import { env } from '../../src/config/env.config';
import { authService } from '../../src/modules/auth/auth.service';
import { GuestSessionModel } from '../../src/modules/auth/guest-session.model';
import { BanModel } from '../../src/modules/reports/ban.model';

describe('AuthService Token Rotation & Reuse Detection', () => {
  beforeEach(() => {
    jest.spyOn(BanModel, 'findOne').mockReturnValue({ lean: jest.fn().mockResolvedValue(null) } as never);
  });

  it('revokes entire token family when a rotated refresh token is replayed', async () => {
    const staleRefresh = jwt.sign(
      { type: 'refresh', sub: 'gst_victim', sid: 'ses_123', fid: 'fam_compromised', jti: 'old_jti' },
      env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    jest.spyOn(GuestSessionModel, 'findOne').mockResolvedValue({
      sessionId: 'ses_123',
      guestId: 'gst_victim',
      tokenFamilyId: 'fam_compromised',
      refreshTokenHash: 'different_hash_of_newer_rotated_token',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 3600_000),
    } as never);

    const updateManySpy = jest.spyOn(GuestSessionModel, 'updateMany').mockResolvedValue({ modifiedCount: 1 } as never);

    await expect(authService.refreshSession(staleRefresh, 'fp_hash')).rejects.toMatchObject({
      statusCode: 401,
      code: 'TOKEN_REUSE_DETECTED',
    });

    expect(updateManySpy).toHaveBeenCalledWith(
      { tokenFamilyId: 'fam_compromised', revokedAt: null },
      expect.objectContaining({ $set: expect.objectContaining({ revokedReason: 'refresh_token_reuse_detected' }) })
    );
  });

  it('rejects tampered access tokens', () => {
    expect(() => authService.verifyAccessToken('not.a.valid.jwt')).toThrow();
  });
});