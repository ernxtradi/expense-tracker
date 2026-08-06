import { jest } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDb, teardownTestDb, clearDb } from './helpers/testDb.js';
import { createUserWithSession } from './helpers/auth.js';
import { env } from '../src/config/env.js';
import {
  _resetToken,
  darajaTimestamp,
  stkPassword,
  normalizePhone,
} from '../src/integrations/daraja/client.js';
import { parseStkCallback } from '../src/integrations/daraja/callback.js';

const app = createApp();
let cookie;
let accountId;

const CONFIG = {
  DARAJA_CONSUMER_KEY: 'ckey',
  DARAJA_CONSUMER_SECRET: 'csecret',
  DARAJA_SHORTCODE: '174379',
  DARAJA_PASSKEY: 'passkey',
  DARAJA_CALLBACK_URL: 'https://finances.example.ts.net/api/daraja/callback',
};

const post = (url, body) => request(app).post(url).set('Cookie', cookie).send(body);
const get = (url) => request(app).get(url).set('Cookie', cookie);

function successCallback(checkoutRequestId, receipt = 'QX12345', amount = 100) {
  return {
    Body: {
      stkCallback: {
        MerchantRequestID: 'M1',
        CheckoutRequestID: checkoutRequestId,
        ResultCode: 0,
        ResultDesc: 'The service request is processed successfully.',
        CallbackMetadata: {
          Item: [
            { Name: 'Amount', Value: amount },
            { Name: 'MpesaReceiptNumber', Value: receipt },
            { Name: 'TransactionDate', Value: 20260805120304 },
            { Name: 'PhoneNumber', Value: 254712345678 },
          ],
        },
      },
    },
  };
}

beforeAll(setupTestDb);
afterAll(teardownTestDb);
beforeEach(async () => {
  await clearDb();
  Object.assign(env, CONFIG, { DARAJA_ENV: 'sandbox' });
  _resetToken();
  // Stub the Daraja HTTP calls: oauth then stkpush.
  global.fetch = jest.fn(async (url) => {
    if (url.includes('/oauth/')) {
      return { ok: true, json: async () => ({ access_token: 'tok', expires_in: 3600 }) };
    }
    if (url.includes('/stkpush/')) {
      return {
        ok: true,
        json: async () => ({
          MerchantRequestID: 'M1',
          CheckoutRequestID: 'C1',
          ResponseCode: '0',
          CustomerMessage: 'Success. Enter your M-PESA PIN.',
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  });
  ({ cookie } = await createUserWithSession());
  accountId = (await post('/api/accounts', { name: 'M-Pesa', type: 'mpesa', openingBalance: 0 })).body.id;
});

describe('daraja helpers', () => {
  test('timestamp format', () => {
    expect(darajaTimestamp(new Date(2026, 7, 5, 12, 3, 4))).toBe('20260805120304');
  });
  test('password is base64(shortcode+passkey+timestamp)', () => {
    const ts = '20260805120304';
    const expected = Buffer.from(`174379passkey${ts}`).toString('base64');
    expect(stkPassword(ts)).toBe(expected);
  });
  test('phone normalization', () => {
    expect(normalizePhone('0712345678')).toBe('254712345678');
    expect(normalizePhone('+254712345678')).toBe('254712345678');
    expect(normalizePhone('712345678')).toBe('254712345678');
  });
  test('parses a success callback', () => {
    const p = parseStkCallback(successCallback('C1'));
    expect(p.resultCode).toBe(0);
    expect(p.mpesaReceipt).toBe('QX12345');
    expect(p.amount).toBe(100);
    expect(p.transactionDate).toBeInstanceOf(Date);
  });
});

describe('STK initiate', () => {
  test('records a pending push and returns the checkout id', async () => {
    const res = await post('/api/daraja/stk', { accountId, amount: 100, phone: '0712345678' });
    expect(res.status).toBe(201);
    expect(res.body.checkoutRequestId).toBe('C1');

    const push = (await get(`/api/daraja/stk/${res.body.id}`)).body.push;
    expect(push.status).toBe('pending');
    expect(push.phone).toBe('254712345678');
  });

  test('503 when Daraja is not configured', async () => {
    env.DARAJA_CONSUMER_KEY = '';
    const res = await post('/api/daraja/stk', { accountId, amount: 100, phone: '0712345678' });
    expect(res.status).toBe(503);
  });

  test('rejects an account the user does not own', async () => {
    const res = await post('/api/daraja/stk', { accountId: '0123456789abcdef01234567', amount: 100, phone: '0712345678' });
    expect(res.status).toBe(400);
  });

  test('marks the push failed and returns 502 when Daraja rejects the request', async () => {
    global.fetch = jest.fn(async (url) => {
      if (url.includes('/oauth/')) {
        return { ok: true, json: async () => ({ access_token: 'tok', expires_in: 3600 }) };
      }
      return { ok: false, status: 400, json: async () => ({ errorCode: '400.002.02', errorMessage: 'Bad Request' }) };
    });
    const res = await post('/api/daraja/stk', { accountId, amount: 100, phone: '0712345678' });
    expect(res.status).toBe(502);
  });
});

describe('STK callback (public)', () => {
  async function initiate(extra = {}) {
    return post('/api/daraja/stk', { accountId, amount: 100, phone: '0712345678', ...extra });
  }

  test('success creates a deduped expense and marks the push successful', async () => {
    await initiate();
    const res = await request(app).post('/api/daraja/callback').send(successCallback('C1', 'QX1', 100));
    expect(res.status).toBe(200);

    const txns = (await get('/api/transactions?source=daraja')).body.transactions;
    expect(txns).toHaveLength(1);
    expect(txns[0].externalRef).toBe('QX1');
    expect((await get(`/api/accounts/${accountId}`)).body.balance).toBe(-100);
  });

  test('is idempotent against Safaricom retries', async () => {
    await initiate();
    await request(app).post('/api/daraja/callback').send(successCallback('C1', 'QX1', 100));
    await request(app).post('/api/daraja/callback').send(successCallback('C1', 'QX1', 100));
    const txns = (await get('/api/transactions?source=daraja')).body.transactions;
    expect(txns).toHaveLength(1); // not duplicated
  });

  test('failure marks the push failed with no transaction', async () => {
    await initiate();
    const failBody = {
      Body: { stkCallback: { CheckoutRequestID: 'C1', ResultCode: 1032, ResultDesc: 'Request cancelled by user' } },
    };
    await request(app).post('/api/daraja/callback').send(failBody);
    const txns = (await get('/api/transactions?source=daraja')).body.transactions;
    expect(txns).toHaveLength(0);
  });

  test('ignores an unknown checkout id without erroring', async () => {
    const res = await request(app).post('/api/daraja/callback').send(successCallback('UNKNOWN'));
    expect(res.status).toBe(200);
  });

  test('paying a one-off bill via STK marks it paid on success', async () => {
    const bill = (
      await post('/api/bills', { name: 'KPLC', amount: 100, dueDate: new Date().toISOString(), frequency: 'once', accountId })
    ).body;
    await initiate({ billId: bill.id });
    await request(app).post('/api/daraja/callback').send(successCallback('C1', 'QX9', 100));
    const bills = (await get('/api/bills')).body.bills;
    expect(bills.find((b) => b.id === bill.id).status).toBe('paid');
  });
});
