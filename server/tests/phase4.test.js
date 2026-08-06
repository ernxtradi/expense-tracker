import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDb, teardownTestDb, clearDb } from './helpers/testDb.js';
import { createUserWithSession } from './helpers/auth.js';
import { addMonths } from '../src/utils/dates.js';

const app = createApp();
let cookie;
const post = (url, body) => request(app).post(url).set('Cookie', cookie).send(body);
const get = (url) => request(app).get(url).set('Cookie', cookie);

async function makeAccount(o = {}) {
  return (await post('/api/accounts', { name: 'M-Pesa', type: 'mpesa', openingBalance: 20000, ...o })).body;
}

beforeAll(setupTestDb);
afterAll(teardownTestDb);
beforeEach(async () => {
  await clearDb();
  ({ cookie } = await createUserWithSession());
});

describe('loan amortization', () => {
  test('reducing-balance schedule: interest on the outstanding balance', async () => {
    const loan = (
      await post('/api/loans', {
        direction: 'owed-by-me',
        counterparty: 'KCB',
        source: 'bank',
        principal: 12000,
        interestRate: 12, // 1% / month
        interestType: 'reducing',
        termMonths: 12,
      })
    ).body;
    expect(loan.schedule).toHaveLength(12);
    expect(loan.schedule[0].interestPortion).toBe(120); // 12000 * 1%

    const detail = (await get(`/api/loans/${loan.id}`)).body;
    expect(detail.scheduleTotals.principal).toBe(12000); // principals sum exactly
    expect(detail.scheduleTotals.interest).toBeGreaterThan(0);
    expect(detail.scheduleTotals.total).toBeCloseTo(12000 + detail.scheduleTotals.interest, 2);
  });

  test('flat interest: charged on original principal, split evenly', async () => {
    const loan = (
      await post('/api/loans', {
        direction: 'owed-by-me',
        counterparty: 'Tala',
        source: 'tala',
        principal: 12000,
        interestRate: 12,
        interestType: 'flat',
        termMonths: 12,
      })
    ).body;
    expect(loan.schedule[0].principalPortion).toBe(1000);
    expect(loan.schedule[0].interestPortion).toBe(120); // 1440 total / 12
    const detail = (await get(`/api/loans/${loan.id}`)).body;
    expect(detail.scheduleTotals.interest).toBeCloseTo(1440, 2);
  });

  test('zero interest: equal principal instalments, no interest', async () => {
    const loan = (
      await post('/api/loans', {
        direction: 'owed-to-me',
        counterparty: 'Brian',
        principal: 12000,
        interestRate: 0,
        termMonths: 12,
      })
    ).body;
    expect(loan.schedule[0].interestPortion).toBe(0);
    expect(loan.schedule[0].principalPortion).toBe(1000);
  });

  test('repayments mark schedule instalments paid', async () => {
    const acc = await makeAccount();
    const loan = (
      await post('/api/loans', {
        direction: 'owed-by-me',
        counterparty: 'SACCO',
        source: 'sacco',
        principal: 1200,
        interestRate: 0,
        termMonths: 12,
      })
    ).body;
    // Pay the first two instalments (100 each at 0% over 12 months).
    await post(`/api/loans/${loan.id}/repayments`, { amount: 200, accountId: acc.id });
    const detail = (await get(`/api/loans/${loan.id}`)).body;
    expect(detail.schedule.filter((s) => s.paid)).toHaveLength(2);
  });
});

describe('recurring bills + overdue', () => {
  test('paying a monthly bill rolls it forward instead of settling', async () => {
    const acc = await makeAccount();
    const due = new Date();
    const bill = (
      await post('/api/bills', {
        name: 'Rent',
        amount: 15000,
        dueDate: due.toISOString(),
        frequency: 'monthly',
        accountId: acc.id,
      })
    ).body;
    const paid = await post(`/api/bills/${bill.id}/pay`, {});
    expect(paid.body.bill.status).toBe('upcoming'); // rolled forward, not "paid"
    expect(new Date(paid.body.bill.dueDate).getMonth()).toBe(addMonths(due, 1).getMonth());
  });

  test('a past-due bill is persisted as overdue when listed', async () => {
    const acc = await makeAccount();
    await post('/api/bills', {
      name: 'Old',
      amount: 100,
      dueDate: '2020-01-01',
      frequency: 'once',
      accountId: acc.id,
    });
    const res = await get('/api/bills');
    expect(res.body.bills[0].status).toBe('overdue');
  });

  test('reminders surface overdue and due-soon bills', async () => {
    const acc = await makeAccount();
    await post('/api/bills', { name: 'Soon', amount: 50, dueDate: new Date().toISOString(), accountId: acc.id, reminderDaysBefore: 3 });
    const res = await get('/api/reports/reminders');
    const soon = res.body.reminders.find((r) => r.name === 'Soon');
    expect(soon).toBeTruthy();
    expect(soon.amount).toBe(50); // regression: was NaN via Number(Decimal128)
  });
});

describe('recurring income', () => {
  test('materializes missed periods on dashboard load', async () => {
    const acc = await makeAccount();
    await post('/api/recurring', {
      name: 'Salary',
      accountId: acc.id,
      amount: 50000,
      frequency: 'monthly',
      nextRunDate: addMonths(new Date(), -2).toISOString(), // 2 months overdue
    });
    // Loading the dashboard runs maintenance.
    await get('/api/reports/dashboard');
    const income = await get('/api/transactions?type=income');
    expect(income.body.transactions.length).toBeGreaterThanOrEqual(2);
    expect(income.body.transactions.every((t) => t.amount === 50000)).toBe(true);
  });

  test('re-running maintenance does not duplicate materialized income', async () => {
    const acc = await makeAccount();
    await post('/api/recurring', {
      name: 'Salary',
      accountId: acc.id,
      amount: 50000,
      frequency: 'monthly',
      nextRunDate: addMonths(new Date(), -2).toISOString(),
    });
    await get('/api/reports/dashboard');
    const first = (await get('/api/transactions?type=income')).body.total;
    await get('/api/reports/dashboard'); // second maintenance pass
    const second = (await get('/api/transactions?type=income')).body.total;
    expect(second).toBe(first); // idempotent — no duplicate salary
  });
});
