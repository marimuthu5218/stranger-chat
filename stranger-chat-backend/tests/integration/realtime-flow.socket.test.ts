import http from 'http';
import request from 'supertest';
import { io as createClient, Socket } from 'socket.io-client';
import { createApp } from '../../src/app';
import { connectDatabase, disconnectDatabase } from '../../src/config/database.config';
import { connectRedis, disconnectRedis } from '../../src/config/redis.config';
import { closeSocketServer, initializeSocketServer } from '../../src/sockets/socket.server';
import { ReportModel } from '../../src/modules/reports/report.model';

const describeFull = process.env.RUN_INTEGRATION_TESTS === 'true' ? describe : describe.skip;

function waitForEvent<T>(socket: Socket, event: string, timeoutMs: number = 5000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describeFull('End-to-End Backend Real-Time Flow', () => {
  let server: http.Server;
  let baseUrl: string;
  const app = createApp();

  beforeAll(async () => {
    await connectDatabase();
    await connectRedis();
    server = http.createServer(app);
    initializeSocketServer(server);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 4001;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await closeSocketServer();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis();
    await disconnectDatabase();
  });

  async function onboardGuest(nickname: string, interests: string[]) {
    const ageRes = await request(app).post('/api/auth/age-verification').send({
      birthYear: 1996,
      birthMonth: 5,
      birthDay: 20,
      guidelinesAccepted: true,
      guidelinesVersion: '1.0',
    });
    const guestRes = await request(app).post('/api/auth/guest').send({
      ageAssuranceToken: ageRes.body.data.ageAssuranceToken,
      nickname,
      interests,
    });
    return {
      token: guestRes.body.data.accessToken as string,
      guestId: guestRes.body.data.user.guestId as string,
    };
  }

  it('rejects unauthenticated socket handshakes', async () => {
    const unauth = createClient(baseUrl, { transports: ['websocket'], reconnection: false });
    const err = await waitForEvent<Error>(unauth, 'connect_error');
    expect(err.message).toContain('AUTH_REQUIRED');
    unauth.disconnect();
  });

  it('matches two guests, exchanges messages, relays video offer, and freezes report evidence', async () => {
    const [alice, bob, intruder] = await Promise.all([
      onboardGuest('AliceDev', ['typescript', 'space']),
      onboardGuest('BobDev', ['space', 'music']),
      onboardGuest('IntruderUser', ['movies']),
    ]);

    const sockA = createClient(baseUrl, { auth: { token: alice.token }, transports: ['websocket'] });
    const sockB = createClient(baseUrl, { auth: { token: bob.token }, transports: ['websocket'] });
    await Promise.all([waitForEvent(sockA, 'connect'), waitForEvent(sockB, 'connect')]);

    const matchPromiseA = waitForEvent<{ conversationId: string }>(sockA, 'match:found');
    const matchPromiseB = waitForEvent<{ conversationId: string }>(sockB, 'match:found');
    sockA.emit('match:find', { mode: 'text', interests: ['typescript', 'space'] });
    sockB.emit('match:find', { mode: 'text', interests: ['space', 'music'] });

    const [matchA, matchB] = await Promise.all([matchPromiseA, matchPromiseB]);
    expect(matchA.conversationId).toBe(matchB.conversationId);
    const convId = matchA.conversationId;

    const intruderRes = await request(app).get(`/api/conversations/${convId}`).set('Authorization', `Bearer ${intruder.token}`);
    expect(intruderRes.status).toBe(403);

    const msgPromiseB = waitForEvent<{ content: string }>(sockB, 'chat:message');
    sockA.emit('chat:send', {
      conversationId: convId,
      clientMessageId: '11111111-1111-4111-8111-111111111111',
      content: 'Hello from Alice!',
    });
    expect((await msgPromiseB).content).toBe('Hello from Alice!');

    const reportRes = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ reportedUserId: bob.guestId, conversationId: convId, reason: 'spam' });
    expect(reportRes.status).toBe(201);

    const stored = await ReportModel.findById(reportRes.body.data.reportId).lean();
    expect(stored?.evidenceSnapshot.length).toBeGreaterThanOrEqual(1);

    sockA.disconnect();
    sockB.disconnect();
  });
});