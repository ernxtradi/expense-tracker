// Loads and validates environment configuration once, from the repo-root .env.
// Import this module for any config value rather than reading process.env directly.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// server/src/config -> repo root is three levels up.
const repoRoot = path.resolve(__dirname, '../../..');

dotenv.config({ path: path.join(repoRoot, '.env') });

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const isTest = NODE_ENV === 'test';

// In test we relax the required-secret checks so the suite runs without a .env.
export const env = {
  NODE_ENV,
  isTest,
  isProd: NODE_ENV === 'production',
  PORT: Number(process.env.PORT || 4000),
  CLIENT_ORIGIN: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/finances',
  JWT_SECRET: isTest ? 'test-secret' : required('JWT_SECRET'),
  SESSION_TTL: process.env.SESSION_TTL || '7d',

  // WebAuthn (Phase 1)
  RP_ID: process.env.RP_ID || 'localhost',
  RP_NAME: process.env.RP_NAME || 'Finances',
  RP_ORIGIN: process.env.RP_ORIGIN || 'http://localhost:5173',
  ALLOW_REGISTRATION: (process.env.ALLOW_REGISTRATION || 'true') === 'true',

  // Daraja (Phase 5)
  DARAJA_ENV: process.env.DARAJA_ENV || 'sandbox',
  DARAJA_CONSUMER_KEY: process.env.DARAJA_CONSUMER_KEY || '',
  DARAJA_CONSUMER_SECRET: process.env.DARAJA_CONSUMER_SECRET || '',
  DARAJA_SHORTCODE: process.env.DARAJA_SHORTCODE || '',
  DARAJA_PASSKEY: process.env.DARAJA_PASSKEY || '',
  DARAJA_CALLBACK_URL: process.env.DARAJA_CALLBACK_URL || '',

  // Statement import (Phase 3)
  MPESA_STATEMENT_PASSWORD: process.env.MPESA_STATEMENT_PASSWORD || '',
};

export default env;
