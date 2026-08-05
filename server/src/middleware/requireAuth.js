// Gate for protected routes. Reads the session cookie, loads the user, and
// attaches it to req.user. All resource queries downstream scope by req.user.id.
import { readSession } from '../auth/session.js';
import { User } from '../models/User.js';
import { httpError } from './errorHandler.js';

export async function requireAuth(req, res, next) {
  try {
    const userId = readSession(req);
    if (!userId) throw httpError(401, 'Not authenticated');
    const user = await User.findById(userId);
    if (!user) throw httpError(401, 'Session user no longer exists');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// Populates req.user if a valid session exists, but never rejects. Used by the
// registration flow to tell "adding a device while logged in" from a cold start.
export async function optionalAuth(req, _res, next) {
  try {
    const userId = readSession(req);
    if (userId) req.user = await User.findById(userId);
  } catch {
    // ignore — treated as anonymous
  }
  next();
}

export default requireAuth;
