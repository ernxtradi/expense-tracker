import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDb, teardownTestDb, clearDb } from './helpers/testDb.js';
import { createUserWithSession } from './helpers/auth.js';
import { seedDefaultCategories } from '../src/services/seedService.js';
import { parseSms } from '../src/importers/mpesa/sms.js';

const app = createApp();
let cookie;
let user;
let accountId;
const post = (url, body) => request(app).post(url).set('Cookie', cookie).send(body);
const get = (url) => request(app).get(url).set('Cookie', cookie);

beforeAll(setupTestDb);
afterAll(teardownTestDb);
beforeEach(async () => {
  await clearDb();
  ({ user, cookie } = await createUserWithSession());
  await seedDefaultCategories(user.id);
  accountId = (await post('/api/accounts', { name: 'M-Pesa', type: 'mpesa', openingBalance: 0 })).body.id;
});

async function categoryId(name) {
  const cats = (await get('/api/categories')).body.categories;
  return cats.find((c) => c.name === name).id;
}

describe('categorization rules', () => {
  test('apply rules + keywords categorizes uncategorized transactions', async () => {
    const shopping = await categoryId('Shopping');
    await post('/api/rules', { matchType: 'contains', pattern: 'naivas', categoryId: shopping });

    // Two uncategorized expenses.
    await post('/api/transactions', { accountId, type: 'expense', amount: 500, merchant: 'Naivas Westlands' });
    await post('/api/transactions', { accountId, type: 'expense', amount: 100, note: 'Buy Airtime' });

    const res = await post('/api/rules/apply', {});
    expect(res.body.updated).toBe(2); // rule -> Naivas, keyword -> Airtime

    const txns = (await get('/api/transactions')).body.transactions;
    expect(txns.every((t) => t.categoryId)).toBe(true);
  });

  test('rejects a rule pointing at a foreign category', async () => {
    const res = await post('/api/rules', { pattern: 'x', categoryId: '0123456789abcdef01234567' });
    expect(res.status).toBe(400);
  });
});

describe('CSV export', () => {
  test('transactions.csv streams a header + rows', async () => {
    await post('/api/transactions', { accountId, type: 'expense', amount: 250, merchant: 'Java House' });
    const res = await get('/api/export/transactions.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.text.split('\n')[0]).toContain('Date,Type,Account');
    expect(res.text).toContain('Java House');
    expect(res.text).toContain('250');
  });

  test('neutralizes CSV formula injection in text cells', async () => {
    await post('/api/transactions', { accountId, type: 'expense', amount: 10, merchant: '=cmd()' });
    const res = await get('/api/export/transactions.csv');
    expect(res.text).toContain("'=cmd()"); // prefixed with a single quote
    expect(res.text).not.toMatch(/,=cmd\(\)/); // never a bare leading =
  });

  test('summary.csv aggregates by category', async () => {
    const food = await categoryId('Food');
    await post('/api/transactions', { accountId, type: 'expense', amount: 300, categoryId: food });
    const res = await get('/api/export/summary.csv?type=expense');
    expect(res.text).toContain('Category,Total');
    expect(res.text).toContain('Food,300');
  });
});

describe('M-Pesa SMS parsing', () => {
  const SMS = [
    'SGH1ABCDE Confirmed. Ksh1,000.00 sent to JANE DOE 0722123456 on 1/8/26 at 9:15 AM. New M-PESA balance is Ksh5,000.00.',
    'SGH2FGHIJ Confirmed. You have received Ksh5,000.00 from JOHN 254712345678 on 2/8/26 at 10:00 AM.',
    'SGH3KLMNO Confirmed. Ksh500.00 paid to NAIVAS on 3/8/26 at 11:00 AM.',
    'SGH4PQRST Confirmed. You bought Ksh100.00 of airtime on 4/8/26 at 8:00 AM.',
  ].join('\n');

  test('parses direction, amount, counterparty, and receipt', () => {
    const rows = parseSms(SMS);
    expect(rows).toHaveLength(4);
    const sent = rows.find((r) => r.externalRef === 'SGH1ABCDE');
    expect(sent.type).toBe('expense');
    expect(sent.amount).toBe(1000);
    expect(sent.merchant).toBe('JANE DOE');
    const received = rows.find((r) => r.externalRef === 'SGH2FGHIJ');
    expect(received.type).toBe('income');
    expect(received.amount).toBe(5000);
    expect(received.merchant).toBe('JOHN');
    expect(rows.find((r) => r.externalRef === 'SGH4PQRST').merchant).toBe('Airtime');
  });

  test('SMS import stages a reviewable batch and commits', async () => {
    const staged = await post('/api/imports/sms', { text: SMS, accountId });
    expect(staged.status).toBe(201);
    expect(staged.body.batch.rows).toHaveLength(4);

    const commit = await post(`/api/imports/${staged.body.batch.id}/commit`, {});
    expect(commit.body.imported).toBe(4);
    // 5000 income - (1000 + 500 + 100) expenses
    expect((await get(`/api/accounts/${accountId}`)).body.balance).toBe(3400);
  });
});
