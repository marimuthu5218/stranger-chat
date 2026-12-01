import request from 'supertest';
import { createApp } from '../../src/app';
import * as dbConfig from '../../src/config/database.config';
import * as redisConfig from '../../src/config/redis.config';

describe('GET /api/health', () => {
  const app = createApp();

  it('returns 200 when MongoDB and Redis are healthy', async () => {
    jest.spyOn(dbConfig, 'isDatabaseHealthy').mockResolvedValue(true);
    jest.spyOn(redisConfig, 'isRedisHealthy').mockResolvedValue(true);
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });

  it('returns 503 when Redis is unavailable', async () => {
    jest.spyOn(dbConfig, 'isDatabaseHealthy').mockResolvedValue(true);
    jest.spyOn(redisConfig, 'isRedisHealthy').mockResolvedValue(false);
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.data.services.redis).toBe('down');
  });
});