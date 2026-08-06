import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDb, teardownTestDb, clearDb } from './helpers/testDb.js';
import { createUserWithSession } from './helpers/auth.js';

const app = createApp();
let cookie;

const post = (url, body) => request(app).post(url).set('Cookie', cookie).send(body);
const get = (url) => request(app).get(url).set('Cookie', cookie);

async function makeAccount(overrides = {}) {
  return (await post('/api/accounts', { name: 'M-Pesa', type: 'mpesa', openingBalance: 2000, ...overrides })).body;
}

beforeAll(setupTestDb);
afterAll(teardownTestDb);
beforeEach(async () => {
  await clearDb();
  ({ cookie } = await createUserWithSession());
});

describe('reports / dashboard', () => {
  test('dashboard summarizes cash, income/expense, and split-aware categories', async () => {
    const acc = await makeAccount({ openingBalance: 1000 });
    const food = (await post('/api/categories', { name: 'Food', type: 'expense' })).body;
    const transport = (await post('/api/categories', { name: 'Transport', type: 'expense' })).body;

    await post('/api/transactions', { accountId: acc.id, type: 'income', amount: 5000, date: new Date() });
    // A split expense: 200 -> Food 120 / Transport 80
    await post('/api/transactions', {
      accountId: acc.id,
      type: 'expense',
      amount: 200,
      date: new Date(),
      splits: [
        { amount: 120, categoryId: food.id },
        { amount: 80, categoryId: transport.id },
      ],
    });

    const res = await get('/api/reports/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.income).toBe(5000);
    expect(res.body.expense).toBe(200); // split counted once, via children
    expect(res.body.net).toBe(4800);
    expect(res.body.totalCash).toBe(1000 + 5000 - 200);

    const foodRow = res.body.expenseByCategory.find((c) => c.categoryId === food.id);
    expect(foodRow.total).toBe(120); // split child reached the category rollup
  });

  test('trend returns a zero-filled monthly series', async () => {
    const res = await get('/api/reports/trend?months=6');
    expect(res.body.trend).toHaveLength(6);
    expect(res.body.trend.every((p) => 'income' in p && 'expense' in p)).toBe(true);
  });

  test('dateTo filter is inclusive of the whole selected day', async () => {
    const acc = await makeAccount();
    // A transaction late on Aug 31 (UTC). A naive `$lte new Date("2026-08-31")`
    // (UTC midnight) would wrongly exclude it.
    await post('/api/transactions', {
      accountId: acc.id,
      type: 'expense',
      amount: 42,
      date: '2026-08-31T22:00:00.000Z',
    });
    const res = await get('/api/transactions?dateFrom=2026-08-01&dateTo=2026-08-31');
    expect(res.body.transactions).toHaveLength(1);
    expect(res.body.transactions[0].amount).toBe(42);
  });
});

describe('bills', () => {
  test('create then pay logs a linked expense and marks paid', async () => {
    const acc = await makeAccount({ openingBalance: 3000 });
    const bill = (
      await post('/api/bills', { name: 'Zuku Internet', amount: 3500, dueDate: new Date(), frequency: 'once', accountId: acc.id })
    ).body;
    expect(bill.status).toBe('upcoming');

    const paid = await post(`/api/bills/${bill.id}/pay`, {});
    expect(paid.status).toBe(200);
    expect(paid.body.bill.status).toBe('paid');
    expect(paid.body.transaction.amount).toBe(3500);
    expect(paid.body.transaction.type).toBe('expense');

    // Balance dropped by the bill amount.
    const balance = (await get(`/api/accounts/${acc.id}`)).body.balance;
    expect(balance).toBe(3000 - 3500);
  });

  test('a past-due bill reads as overdue even before Phase 4 transitions it', async () => {
    const acc = await makeAccount();
    await post('/api/bills', {
      name: 'Old rent',
      amount: 100,
      dueDate: '2020-01-01',
      accountId: acc.id,
    });
    const res = await get('/api/bills');
    expect(res.body.bills[0].status).toBe('overdue');
  });

  test('cannot pay a bill twice', async () => {
    const acc = await makeAccount();
    const bill = (await post('/api/bills', { name: 'Rent', amount: 100, dueDate: new Date(), frequency: 'once', accountId: acc.id })).body;
    await post(`/api/bills/${bill.id}/pay`, {});
    const again = await post(`/api/bills/${bill.id}/pay`, {});
    expect(again.status).toBe(409);
  });
});

describe('loans', () => {
  test('outstanding starts at principal and reduces with repayments', async () => {
    const acc = await makeAccount({ openingBalance: 10000 });
    const loan = (
      await post('/api/loans', {
        direction: 'owed-by-me',
        counterparty: 'Fuliza',
        source: 'fuliza',
        principal: 1000,
      })
    ).body;
    expect(loan.outstandingBalance).toBe(1000);
    expect(loan.status).toBe('active');

    const r1 = await post(`/api/loans/${loan.id}/repayments`, { amount: 400, accountId: acc.id });
    expect(r1.body.loan.outstandingBalance).toBe(600);
    expect(r1.body.transaction.type).toBe('expense'); // owed-by-me -> cash out

    const r2 = await post(`/api/loans/${loan.id}/repayments`, { amount: 600 });
    expect(r2.body.loan.outstandingBalance).toBe(0);
    expect(r2.body.loan.status).toBe('paid');
  });

  test('owed-to-me repayment logs income', async () => {
    const acc = await makeAccount();
    const loan = (
      await post('/api/loans', { direction: 'owed-to-me', counterparty: 'Brian', principal: 500 })
    ).body;
    const r = await post(`/api/loans/${loan.id}/repayments`, { amount: 200, accountId: acc.id });
    expect(r.body.transaction.type).toBe('income');
    expect(r.body.loan.outstandingBalance).toBe(300);
  });
});
