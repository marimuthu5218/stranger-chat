import request from 'supertest';
import { createApp } from '../../src/app';
import { BanModel } from '../../src/modules/reports/ban.model';

describe('Auth Routes Security & Age Gate', () => {
  const app = createApp();

  beforeEach(() => {
    jest.spyOn(BanModel, 'findOne').mockReturnValue({ lean: jest.fn().mockResolvedValue(null) } as never);
  });

  it('rejects underage users with 403 UNDERAGE_ACCESS_DENIED', async () => {
    const res = await request(app).post('/api/auth/age-verification').send({
      birthYear: new Date().getUTCFullYear() - 16,
      birthMonth: 6,
      birthDay: 15,
      guidelinesAccepted: true,
      guidelinesVersion: '1.0',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('UNDERAGE_ACCESS_DENIED');
  });

  it('rejects guest creation without a valid ageAssuranceToken', async () => {
    const res = await request(app).post('/api/auth/guest').send({
      ageAssuranceToken: 'invalid-token-value-attempting-bypass',
      nickname: 'BypassAttempt',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('AGE_ASSURANCE_REQUIRED');
  });
});