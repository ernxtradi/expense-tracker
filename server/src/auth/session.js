// Session = a signed JWT in an httpOnly cookie, issued after a successful
// passkey registration or authentication.
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const SESSION_COOKIE = 'session';

export function issueSession(res, userId) {
  const token = jwt.sign({ sub: userId.toString() }, env.JWT_SECRET, {
    expiresIn: env.SESSION_TTL,
  });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE, // HTTPS-only in prod; off for a localhost tunnel
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 30, // 30d ceiling; JWT exp is the real limit
  });
}

export function clearSession(res) {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

// Returns the userId string from a valid session cookie, or null.
export function readSession(req) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return null;
  try {
    return jwt.verify(token, env.JWT_SECRET).sub;
  } catch {
    return null;
  }
}
