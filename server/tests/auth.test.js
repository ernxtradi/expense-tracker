// Exercises the WebAuthn option/gating logic over HTTP. The full register/login
// handshake needs a real browser authenticator, so verification of an actual
// assertion is covered manually (see README) rather than here.
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDb, teardownTestDb, clearDb } from './helpers/testDb.js';
import { User } from '../src/models/User.js';

const app = createApp();

beforeAll(setupTestDb);
afterAll(teardownTestDb);
beforeEach(clearDb);

describe('registration options', () => {
  test('bootstraps the first user and returns a challenge', async () => {
    const res = await request(app)
      .post('/api/auth/register/options')
      .send({ email: 'me@example.com', displayName: 'Me' });
    expect(res.status).toBe(200);
    expect(res.body.challenge).toBeTruthy();
    expect(res.body.rp.id).toBe('localhost');

    const user = await User.findOne({ email: 'me@example.com' }).select('+currentChallenge');
    expect(user).toBeTruthy();
    expect(user.isOwner).toBe(true);
    expect(user.currentChallenge).toBe(res.body.challenge);
  });

  test('requires email and displayName', async () => {
    const res = await request(app).post('/api/auth/register/options').send({ email: 'x@y.z' });
    expect(res.status).toBe(400);
  });
});

describe('login options', () => {
  test('404 when no passkey is registered', async () => {
    const res = await request(app).post('/api/auth/login/options').send({ email: 'nobody@x.z' });
    expect(res.status).toBe(404);
  });
});

describe('session', () => {
  test('/me is 401 without a session', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});
