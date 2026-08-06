// Passkey (WebAuthn) registration + authentication using @simplewebauthn/server.
//
// Flow (both are two-step: get options, then verify the browser's response):
//   Register:  POST /register/options  -> POST /register/verify
//   Login:     POST /login/options     -> POST /login/verify
//
// The one-time challenge is stashed on the user doc (currentChallenge) between
// the two steps. On success we issue a session cookie (the user is logged in).
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { httpError } from '../middleware/errorHandler.js';
import { issueSession, clearSession } from './session.js';
import { seedDefaultCategories } from '../services/seedService.js';

const rp = { id: env.RP_ID, name: env.RP_NAME };

// Whether `email` may (re)register a passkey right now. Bootstrap = nobody has
// enrolled yet; otherwise it needs an active session for that account or the
// ALLOW_REGISTRATION recovery flag. Checked at BOTH options and verify time.
async function registrationAllowed(email, req) {
  const enrolledCount = await User.countDocuments({ 'credentials.0': { $exists: true } });
  const isBootstrap = enrolledCount === 0;
  const loggedIn = req.user && req.user.email === email;
  return { allowed: isBootstrap || loggedIn || env.ALLOW_REGISTRATION, isBootstrap };
}

// base64url <-> bytes helpers (Node supports the 'base64url' encoding).
const toB64Url = (bytes) => Buffer.from(bytes).toString('base64url');
const fromB64Url = (str) => new Uint8Array(Buffer.from(str, 'base64url'));

// --- Registration ---------------------------------------------------------

export async function registerOptions(req, res, next) {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const displayName = (req.body.displayName || '').trim();
    if (!email || !displayName) throw httpError(400, 'email and displayName are required');

    let user = await User.findOne({ email });

    const { allowed, isBootstrap } = await registrationAllowed(email, req);
    if (!allowed) {
      throw httpError(403, 'Registration is disabled. Set ALLOW_REGISTRATION=true to enroll.');
    }

    if (!user) {
      user = await User.create({ email, displayName, isOwner: isBootstrap });
    }

    const options = await generateRegistrationOptions({
      rpName: rp.name,
      rpID: rp.id,
      userID: fromB64Url(toB64Url(user.id)), // stable per-user bytes
      userName: email,
      userDisplayName: displayName,
      attestationType: 'none',
      excludeCredentials: user.credentials.map((c) => ({
        id: c.credentialID,
        transports: c.transports,
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
    });

    user.currentChallenge = options.challenge;
    user.challengeType = 'registration';
    await user.save();
    res.json(options);
  } catch (err) {
    next(err);
  }
}

export async function registerVerify(req, res, next) {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const { response, deviceName } = req.body;
    if (!email || !response) throw httpError(400, 'email and response are required');

    // Re-check the gate here too: the decision must not be made only at options
    // time, since a caller could reach verify by another path.
    const { allowed } = await registrationAllowed(email, req);
    if (!allowed) throw httpError(403, 'Registration is disabled.');

    const user = await User.findOne({ email }).select('+currentChallenge +challengeType');
    // Only a challenge issued FOR registration is acceptable here.
    if (!user || !user.currentChallenge || user.challengeType !== 'registration') {
      throw httpError(400, 'No pending registration');
    }

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: user.currentChallenge,
      expectedOrigin: env.RP_ORIGIN,
      expectedRPID: rp.id,
    });

    if (!verification.verified || !verification.registrationInfo) {
      throw httpError(400, 'Registration could not be verified');
    }

    const { credential } = verification.registrationInfo;
    user.credentials.push({
      credentialID: credential.id,
      publicKey: toB64Url(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports || response.response?.transports || [],
      deviceName: (deviceName || '').trim() || 'Passkey',
    });
    user.currentChallenge = undefined;
    user.challengeType = undefined;
    await user.save();

    // First device for this user -> seed their default categories.
    await seedDefaultCategories(user.id);

    issueSession(res, user.id);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

// --- Authentication -------------------------------------------------------

export async function loginOptions(req, res, next) {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    // No email supplied: fall back to the owner that actually has a passkey
    // (single-user convenience; skips any credential-less bootstrap remnant).
    const user = email
      ? await User.findOne({ email })
      : await User.findOne({ isOwner: true, 'credentials.0': { $exists: true } });
    if (!user || user.credentials.length === 0) {
      throw httpError(404, 'No passkey registered for this account');
    }

    const options = await generateAuthenticationOptions({
      rpID: rp.id,
      userVerification: 'preferred',
      allowCredentials: user.credentials.map((c) => ({
        id: c.credentialID,
        transports: c.transports,
      })),
    });

    user.currentChallenge = options.challenge;
    user.challengeType = 'authentication';
    await user.save();
    // Echo the email so the verify step knows which user to load.
    res.json({ ...options, email: user.email });
  } catch (err) {
    next(err);
  }
}

export async function loginVerify(req, res, next) {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const { response } = req.body;
    if (!email || !response) throw httpError(400, 'email and response are required');

    const user = await User.findOne({ email }).select('+currentChallenge +challengeType');
    // Only a challenge issued FOR authentication is acceptable here.
    if (!user || !user.currentChallenge || user.challengeType !== 'authentication') {
      throw httpError(400, 'No pending login');
    }

    const cred = user.credentials.find((c) => c.credentialID === response.id);
    if (!cred) throw httpError(400, 'Unknown credential');

    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: user.currentChallenge,
      expectedOrigin: env.RP_ORIGIN,
      expectedRPID: rp.id,
      credential: {
        id: cred.credentialID,
        publicKey: fromB64Url(cred.publicKey),
        counter: cred.counter,
        transports: cred.transports,
      },
    });

    if (!verification.verified) throw httpError(401, 'Authentication failed');

    cred.counter = verification.authenticationInfo.newCounter;
    cred.lastUsedAt = new Date();
    user.currentChallenge = undefined;
    user.challengeType = undefined;
    await user.save();

    issueSession(res, user.id);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

// --- Session helpers ------------------------------------------------------

export async function me(req, res) {
  res.json({ user: req.user });
}

export async function logout(req, res) {
  clearSession(res);
  res.json({ ok: true });
}
