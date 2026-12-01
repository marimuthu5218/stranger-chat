import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app';
import { env } from '../../src/config/env.config';
import { GuestSessionModel } from '../../src/modules/auth/guest-session.model';
import { BanModel } from '../../src/modules/reports/ban.model';

describe('Admin RBAC & Safety Route Protection', () => {
  const app = createApp();

  beforeEach(() => {
    jest.spyOn(GuestSessionModel, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        sessionId: 'ses_test',
        guestId: 'gst_regular',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      }),
    } as never);
    jest.spyOn(BanModel, 'findOne').mockReturnValue({ lean: jest.fn().mockResolvedValue(null) } as never);
  });

  it('rejects unauthenticated requests to /api/admin/dashboard with 401', async () => {
    const res = await request(app).get('/api/admin/dashboard');
    expect(res.status).toBe(401);
  });

  it('rejects guest role accessing /api/admin/dashboard with 403 INSUFFICIENT_ROLE', async () => {
    const guestToken = jwt.sign(
      { type: 'access', sub: 'gst_regular', sid: 'ses_test', role: 'guest', ageVerified: true, guidelinesVersion: '1.0' },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '5m' }
    );
    const res = await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${guestToken}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('INSUFFICIENT_ROLE');
  });
});