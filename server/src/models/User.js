// The account owner (and, later, additional household members). Auth is passkey
// only — no password field. Each WebAuthn credential (device) is stored in
// `credentials`. `currentChallenge` holds the one-time challenge between a
// registration/authentication options request and its verification.
import mongoose from 'mongoose';
import { serializePlugin } from './plugins.js';

const credentialSchema = new mongoose.Schema(
  {
    // base64url-encoded credential ID and public key (from @simplewebauthn).
    credentialID: { type: String, required: true },
    publicKey: { type: String, required: true },
    counter: { type: Number, required: true, default: 0 },
    transports: { type: [String], default: [] },
    deviceName: { type: String, default: 'Passkey' },
    createdAt: { type: Date, default: Date.now },
    lastUsedAt: { type: Date },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    displayName: { type: String, required: true, trim: true },
    isOwner: { type: Boolean, default: false },
    credentials: { type: [credentialSchema], default: [] },
    // Transient; cleared after each verify. Not exposed in JSON.
    currentChallenge: { type: String, select: false },
    // What the pending challenge was issued FOR ('registration'|'authentication').
    // A registration challenge must never be accepted by the login verify path
    // or vice-versa — otherwise a login-options call (ungated) could mint a
    // challenge an attacker replays into register/verify to graft a passkey.
    challengeType: { type: String, select: false },
  },
  { timestamps: true },
);

userSchema.plugin(serializePlugin);

// Never leak credential material or challenges to the client.
userSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform(_doc, ret) {
    ret.id = ret._id?.toString?.() ?? ret._id;
    delete ret._id;
    delete ret.currentChallenge;
    ret.credentials = (ret.credentials || []).map((c) => ({
      deviceName: c.deviceName,
      createdAt: c.createdAt,
      lastUsedAt: c.lastUsedAt,
    }));
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
export default User;
