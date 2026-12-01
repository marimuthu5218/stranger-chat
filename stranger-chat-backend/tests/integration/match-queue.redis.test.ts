import { connectRedis, disconnectRedis, redisClient } from '../../src/config/redis.config';
import { MATCH_KEYS, matchQueue } from '../../src/modules/matchmaking/match.queue';

const describeRedis = process.env.RUN_REDIS_TESTS === 'true' ? describe : describe.skip;

describeRedis('Atomic Redis Lua Matchmaking Integration', () => {
  const testIds = ['gst_test_a', 'gst_test_b'];

  beforeAll(async () => {
    await connectRedis();
  });

  afterEach(async () => {
    for (const id of testIds) {
      await matchQueue.cancel(id);
      await redisClient.del(MATCH_KEYS.active(id), MATCH_KEYS.blocks(id));
    }
  });

  afterAll(async () => {
    await disconnectRedis();
  });

  it('atomically matches two concurrent users without duplicate or self-matches', async () => {
    const [resA, resB] = await Promise.all([
      matchQueue.claimOrEnqueue('gst_test_a', 'text', ['coding', 'music'], 60000),
      matchQueue.claimOrEnqueue('gst_test_b', 'text', ['music'], 60000),
    ]);
    expect([resA.outcome, resB.outcome].sort()).toEqual(['MATCHED', 'WAITING']);
  });
});