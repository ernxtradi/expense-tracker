// Safaricom Daraja client for STK Push (Lipa na M-Pesa Online).
//
// Supply credentials via env (see .env.example): DARAJA_CONSUMER_KEY/SECRET,
// DARAJA_SHORTCODE, DARAJA_PASSKEY, DARAJA_CALLBACK_URL, DARAJA_ENV. Start on
// `sandbox`. Uses Node's global fetch; no SDK.
import { env } from '../../config/env.js';

const BASE = {
  sandbox: 'https://sandbox.safaricom.co.ke',
  production: 'https://api.safaricom.co.ke',
};

export function isConfigured() {
  return Boolean(
    env.DARAJA_CONSUMER_KEY &&
      env.DARAJA_CONSUMER_SECRET &&
      env.DARAJA_SHORTCODE &&
      env.DARAJA_PASSKEY &&
      env.DARAJA_CALLBACK_URL,
  );
}

function baseUrl() {
  return BASE[env.DARAJA_ENV] || BASE.sandbox;
}

// Daraja timestamp: YYYYMMDDHHmmss.
export function darajaTimestamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return (
    d.getFullYear().toString() +
    p(d.getMonth() + 1) +
    p(d.getDate()) +
    p(d.getHours()) +
    p(d.getMinutes()) +
    p(d.getSeconds())
  );
}

// STK password = base64(Shortcode + Passkey + Timestamp).
export function stkPassword(timestamp) {
  return Buffer.from(`${env.DARAJA_SHORTCODE}${env.DARAJA_PASSKEY}${timestamp}`).toString('base64');
}

// Normalize a Kenyan number to 2547XXXXXXXX / 2541XXXXXXXX as Daraja expects.
export function normalizePhone(input) {
  let s = String(input || '').replace(/\D/g, '');
  if (s.startsWith('0')) s = `254${s.slice(1)}`;
  else if (s.startsWith('7') || s.startsWith('1')) s = `254${s}`;
  else if (s.startsWith('2540')) s = `254${s.slice(4)}`;
  return s;
}

// --- OAuth token (cached until shortly before expiry) ---
let cachedToken = null;
let tokenExpiresAt = 0;

export async function getAccessToken() {
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
  const auth = Buffer.from(`${env.DARAJA_CONSUMER_KEY}:${env.DARAJA_CONSUMER_SECRET}`).toString(
    'base64',
  );
  const res = await fetch(`${baseUrl()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  if (!res.ok) throw new Error(`Daraja auth failed (${res.status})`);
  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + (Number(data.expires_in || 3600) - 60) * 1000;
  return cachedToken;
}

// Test/lifecycle hook to drop the cached token.
export function _resetToken() {
  cachedToken = null;
  tokenExpiresAt = 0;
}

// Initiate an STK push. Returns Daraja's response
// { MerchantRequestID, CheckoutRequestID, ResponseCode, ResponseDescription, CustomerMessage }.
export async function stkPush({ amount, phone, accountReference, description }) {
  const timestamp = darajaTimestamp();
  const msisdn = normalizePhone(phone);
  const body = {
    BusinessShortCode: env.DARAJA_SHORTCODE,
    Password: stkPassword(timestamp),
    Timestamp: timestamp,
    TransactionType: 'CustomerPayBillOnline',
    Amount: Math.round(Number(amount)), // Daraja takes whole shillings
    PartyA: msisdn,
    PartyB: env.DARAJA_SHORTCODE,
    PhoneNumber: msisdn,
    CallBackURL: env.DARAJA_CALLBACK_URL,
    AccountReference: (accountReference || 'Finances').slice(0, 12),
    TransactionDesc: (description || 'Payment').slice(0, 20),
  };

  const token = await getAccessToken();
  const res = await fetch(`${baseUrl()}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.errorCode) {
    throw new Error(data.errorMessage || `Daraja STK push failed (${res.status})`);
  }
  return data;
}
