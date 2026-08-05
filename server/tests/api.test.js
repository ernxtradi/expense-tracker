import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDb, teardownTestDb, clearDb } from './helpers/testDb.js';
import { createUserWithSession } from './helpers/auth.js';
import { seedDefaultCategories } from '../src/services/seedService.js';

const app = createApp();

let cookie;

async function makeAccount(overrides = {}) {
  const res = await request(app)
    .post('/api/accounts')
    .set('Cookie', cookie)
    .send({ name: 'M-Pesa', type: 'mpesa', openingBalance: 1000, ...overrides });
  return res.body;
}

beforeAll(setupTestDb);
afterAll(teardownTestDb);
beforeEach(async () => {
  await clearDb();
  ({ cookie } = await createUserWithSession());
});

describe('auth gating', () => {
  test('rejects unauthenticated access', async () => {
    const res = await request(app).get('/api/accounts');
    expect(res.status).toBe(401);
  });
});

describe('accounts + balances', () => {
  test('new account balance equals its opening balance', async () => {
    await makeAccount({ openingBalance: 1000 });
    const res = await request(app).get('/api/accounts').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.totalCash).toBe(1000);
    expect(res.body.accounts[0].balance).toBe(1000);
  });

  test('income and expense move the balance exactly', async () => {
    const acc = await makeAccount({ openingBalance: 1000 });
    await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({ accountId: acc.id, type: 'income', amount: 500.5 });
    await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({ accountId: acc.id, type: 'expense', amount: 200.25 });

    const res = await request(app).get(`/api/accounts/${acc.id}`).set('Cookie', cookie);
    expect(res.body.balance).toBe(1300.25);
  });

  test('transfer debits one account and credits the other', async () => {
    const a = await makeAccount({ name: 'Bank', type: 'bank', openingBalance: 5000 });
    const b = await makeAccount({ name: 'M-Pesa', type: 'mpesa', openingBalance: 0 });
    await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({ accountId: a.id, counterAccountId: b.id, type: 'transfer', amount: 1500 });

    const res = await request(app).get('/api/accounts').set('Cookie', cookie);
    const byId = Object.fromEntries(res.body.accounts.map((x) => [x.id, x.balance]));
    expect(byId[a.id]).toBe(3500);
    expect(byId[b.id]).toBe(1500);
    // Transfers don't create/destroy money.
    expect(res.body.totalCash).toBe(5000);
  });

  test('transfer requires a valid, distinct counter account', async () => {
    const a = await makeAccount();
    const res = await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({ accountId: a.id, counterAccountId: a.id, type: 'transfer', amount: 100 });
    expect(res.status).toBe(400);
  });

  test('cannot delete an account with transactions', async () => {
    const acc = await makeAccount();
    await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({ accountId: acc.id, type: 'income', amount: 10 });
    const res = await request(app).delete(`/api/accounts/${acc.id}`).set('Cookie', cookie);
    expect(res.status).toBe(409);
  });
});

describe('splits', () => {
  test('split children sum to parent; balance counts the parent once', async () => {
    const acc = await makeAccount({ openingBalance: 1000 });
    const res = await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({
        accountId: acc.id,
        type: 'expense',
        amount: 100,
        splits: [
          { amount: 60, note: 'food' },
          { amount: 40, note: 'transport' },
        ],
      });
    expect(res.status).toBe(201);
    expect(res.body.isSplitParent).toBe(true);
    expect(res.body.splits).toHaveLength(2);

    const bal = await request(app).get(`/api/accounts/${acc.id}`).set('Cookie', cookie);
    expect(bal.body.balance).toBe(900); // 1000 - 100, not 1000 - 200

    // Default list hides the split children.
    const list = await request(app).get('/api/transactions').set('Cookie', cookie);
    expect(list.body.transactions).toHaveLength(1);
    expect(list.body.transactions[0].isSplitParent).toBe(true);
  });

  test('category filter reaches into split children (not the parent)', async () => {
    const acc = await makeAccount();
    const food = (
      await request(app)
        .post('/api/categories')
        .set('Cookie', cookie)
        .send({ name: 'Food', type: 'expense' })
    ).body;
    const transport = (
      await request(app)
        .post('/api/categories')
        .set('Cookie', cookie)
        .send({ name: 'Transport', type: 'expense' })
    ).body;

    await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({
        accountId: acc.id,
        type: 'expense',
        amount: 100,
        splits: [
          { amount: 60, categoryId: food.id },
          { amount: 40, categoryId: transport.id },
        ],
      });

    const byFood = await request(app)
      .get(`/api/transactions?categoryId=${food.id}`)
      .set('Cookie', cookie);
    expect(byFood.body.transactions).toHaveLength(1);
    expect(byFood.body.transactions[0].amount).toBe(60);
    expect(byFood.body.transactions[0].isSplitParent).toBe(false);
  });

  test('cannot edit amount/category on a split row', async () => {
    const acc = await makeAccount();
    const parent = (
      await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          accountId: acc.id,
          type: 'expense',
          amount: 100,
          splits: [{ amount: 60 }, { amount: 40 }],
        })
    ).body;
    const res = await request(app)
      .patch(`/api/transactions/${parent.id}`)
      .set('Cookie', cookie)
      .send({ amount: 200 });
    expect(res.status).toBe(400);
  });

  test('rejects splits that do not sum to the amount', async () => {
    const acc = await makeAccount();
    const res = await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({
        accountId: acc.id,
        type: 'expense',
        amount: 100,
        splits: [{ amount: 60 }, { amount: 30 }],
      });
    expect(res.status).toBe(400);
  });
});

describe('dedup + filters', () => {
  test('duplicate externalRef is rejected', async () => {
    const acc = await makeAccount();
    const payload = { accountId: acc.id, type: 'expense', amount: 50, externalRef: 'QGR12ABC' };
    const first = await request(app).post('/api/transactions').set('Cookie', cookie).send(payload);
    expect(first.status).toBe(201);
    const second = await request(app).post('/api/transactions').set('Cookie', cookie).send(payload);
    expect(second.status).toBe(409);
  });

  test('filters by type and search text', async () => {
    const acc = await makeAccount();
    await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({ accountId: acc.id, type: 'income', amount: 100, merchant: 'Employer Ltd' });
    await request(app)
      .post('/api/transactions')
      .set('Cookie', cookie)
      .send({ accountId: acc.id, type: 'expense', amount: 30, merchant: 'Naivas' });

    const byType = await request(app)
      .get('/api/transactions?type=expense')
      .set('Cookie', cookie);
    expect(byType.body.transactions).toHaveLength(1);
    expect(byType.body.transactions[0].merchant).toBe('Naivas');

    const bySearch = await request(app)
      .get('/api/transactions?search=employer')
      .set('Cookie', cookie);
    expect(bySearch.body.transactions).toHaveLength(1);
    expect(bySearch.body.transactions[0].type).toBe('income');
  });
});

describe('categories', () => {
  test('create and list categories', async () => {
    await request(app)
      .post('/api/categories')
      .set('Cookie', cookie)
      .send({ name: 'Groceries', type: 'expense', color: '#e07a5f' });
    const res = await request(app).get('/api/categories?type=expense').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.categories.map((c) => c.name)).toContain('Groceries');
  });

  test('seedDefaultCategories creates defaults once and is idempotent', async () => {
    const { user } = await createUserWithSession({ email: 'seed@example.com' });
    const first = await seedDefaultCategories(user.id);
    const second = await seedDefaultCategories(user.id);
    expect(first).toBeGreaterThan(0);
    expect(second).toBe(0); // already seeded -> no duplicates
  });
});
