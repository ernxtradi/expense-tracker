// Test convenience: create a user and mint a valid session cookie for them,
// bypassing the WebAuthn handshake (which needs a real browser authenticator).
// Exercises the same session mechanism requireAuth uses in production.
import jwt from 'jsonwebtoken';
import { User } from '../../src/models/User.js';
import { env } from '../../src/config/env.js';
import { SESSION_COOKIE } from '../../src/auth/session.js';

export async function createUserWithSession(overrides = {}) {
  const user = await User.create({
    email: overrides.email || 'owner@example.com',
    displayName: overrides.displayName || 'Owner',
    isOwner: true,
  });
  const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: '1h' });
  const cookie = `${SESSION_COOKIE}=${token}`;
  return { user, cookie };
}
