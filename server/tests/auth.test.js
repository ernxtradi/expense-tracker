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

  test('blocks enrolling onto an existing account when registration is off', async () => {
    // An owner who already has a passkey (enrolled).
    await User.create({
      email: 'owner@example.com',
      displayName: 'Owner',
      isOwner: true,
      credentials: [{ credentialID: 'abc', publicKey: 'def', counter: 0 }],
    });
    // No session, ALLOW_REGISTRATION defaults to false in tests -> must be denied,
    // otherwise anyone knowing the email could push their own passkey (takeover).
    const res = await request(app)
      .post('/api/auth/register/options')
      .send({ email: 'owner@example.com', displayName: 'Attacker' });
    expect(res.status).toBe(403);
  });

  test('a login-options challenge cannot be replayed into register/verify', async () => {
    // Enrolled owner. The login-options endpoint is ungated, so it hands out a
    // challenge to anyone. That challenge must NOT be usable to graft a new
    // passkey via register/verify (challenge-type binding + gate re-check).
    await User.create({
      email: 'owner@example.com',
      displayName: 'Owner',
      isOwner: true,
      credentials: [{ credentialID: 'abc', publicKey: 'def', counter: 0 }],
    });
    const opts = await request(app)
      .post('/api/auth/login/options')
      .send({ email: 'owner@example.com' });
    expect(opts.status).toBe(200); // challenge issued (for authentication)

    const attack = await request(app)
      .post('/api/auth/register/verify')
      .send({ email: 'owner@example.com', response: { id: 'x', response: {} } });
    expect([400, 403]).toContain(attack.status); // never proceeds to graft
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
