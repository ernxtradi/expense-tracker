import ExcelJS from 'exceljs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDb, teardownTestDb, clearDb } from './helpers/testDb.js';
import { createUserWithSession } from './helpers/auth.js';
import { seedDefaultCategories } from '../src/services/seedService.js';

const app = createApp();
let cookie;
let accountId;

const post = (url, body) => request(app).post(url).set('Cookie', cookie).send(body);
const get = (url) => request(app).get(url).set('Cookie', cookie);

// Real M-Pesa CSVs carry summary/preamble lines above the header — include some
// so the header-detection is exercised.
const MPESA_CSV = `Statement for 2547XXXXXXX
Period: 01 Aug 2026 - 31 Aug 2026

Receipt No.,Completion Time,Details,Transaction Status,Paid In,Withdrawn,Balance
QGR11AAA,2026-08-01 09:15:00,Funds received from 254712345678 - JANE DOE,Completed,5000.00,,15000.00
QGR22BBB,2026-08-02 12:30:00,Pay Bill to 888880 - KPLC PREPAID,Completed,,1500.00,13500.00
QGR33CCC,2026-08-03 08:00:00,Buy Airtime,Completed,,100.00,13400.00
QGR44DDD,2026-08-04 10:00:00,Reversal,Failed,,200.00,13400.00
`;

const EQUITY_CSV = `Transaction Date,Narrative,Debit,Credit,Balance,Reference
2026-08-01,SALARY AUGUST,,80000.00,80000.00,EQREF001
2026-08-05,NAIVAS SUPERMARKET,3200.50,,76799.50,EQREF002
`;

async function attach(fileBuffer, filename, source, contentType) {
  return request(app)
    .post('/api/imports')
    .set('Cookie', cookie)
    .field('source', source)
    .field('accountId', accountId)
    .attach('file', fileBuffer, { filename, contentType });
}

beforeAll(setupTestDb);
afterAll(teardownTestDb);
beforeEach(async () => {
  await clearDb();
  const { user, cookie: c } = await createUserWithSession();
  cookie = c;
  await seedDefaultCategories(user.id); // so category proposals can resolve
  accountId = (await post('/api/accounts', { name: 'M-Pesa', type: 'mpesa', openingBalance: 0 })).body.id;
});

describe('M-Pesa import', () => {
  test('parses rows, skips failed, extracts counterparty, proposes categories', async () => {
    const res = await attach(Buffer.from(MPESA_CSV), 'mpesa.csv', 'mpesa', 'text/csv');
    expect(res.status).toBe(201);
    const rows = res.body.batch.rows;
    expect(rows).toHaveLength(3); // the "Failed" reversal is dropped

    const income = rows.find((r) => r.type === 'income');
    expect(income.amount).toBe(5000);
    expect(income.merchant).toBe('JANE DOE');
    expect(income.externalRef).toBe('QGR11AAA');

    const airtime = rows.find((r) => r.note === 'Buy Airtime');
    expect(airtime.type).toBe('expense');
    expect(airtime.proposedCategoryId).toBeTruthy(); // keyword -> Airtime/Data
  });

  test('flags duplicates already in the ledger and excludes them by default', async () => {
    // Pre-seed a transaction with one of the receipt numbers.
    await post('/api/transactions', {
      accountId,
      type: 'expense',
      amount: 1500,
      externalRef: 'QGR22BBB',
    });
    const res = await attach(Buffer.from(MPESA_CSV), 'mpesa.csv', 'mpesa', 'text/csv');
    const dup = res.body.batch.rows.find((r) => r.externalRef === 'QGR22BBB');
    expect(dup.isDuplicate).toBe(true);
    expect(dup.include).toBe(false);
  });

  test('commit writes the included rows and skips duplicates', async () => {
    const batch = (await attach(Buffer.from(MPESA_CSV), 'mpesa.csv', 'mpesa', 'text/csv')).body.batch;
    const res = await post(`/api/imports/${batch.id}/commit`, {});
    expect(res.body.imported).toBe(3);

    const list = await get('/api/transactions?source=statement-import');
    expect(list.body.transactions).toHaveLength(3);
    // Balance = 5000 income - 1500 - 100 expenses
    const bal = (await get(`/api/accounts/${accountId}`)).body.balance;
    expect(bal).toBe(3400);
  });

  test('re-importing the same file flags everything as duplicate after commit', async () => {
    const b1 = (await attach(Buffer.from(MPESA_CSV), 'mpesa.csv', 'mpesa', 'text/csv')).body.batch;
    await post(`/api/imports/${b1.id}/commit`, {});
    const b2 = (await attach(Buffer.from(MPESA_CSV), 'mpesa.csv', 'mpesa', 'text/csv')).body.batch;
    expect(b2.rows.every((r) => r.isDuplicate)).toBe(true);
  });
});

describe('Equity import', () => {
  test('maps debit/credit to expense/income', async () => {
    const res = await attach(Buffer.from(EQUITY_CSV), 'equity.csv', 'equity', 'text/csv');
    expect(res.status).toBe(201);
    const rows = res.body.batch.rows;
    const salary = rows.find((r) => r.externalRef === 'EQREF001');
    expect(salary.type).toBe('income');
    expect(salary.amount).toBe(80000);
    const shop = rows.find((r) => r.externalRef === 'EQREF002');
    expect(shop.type).toBe('expense');
    expect(shop.amount).toBe(3200.5);
  });
});

describe('Excel import', () => {
  test('reads an .xlsx M-Pesa statement', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Statement');
    ws.addRow(['Receipt No.', 'Completion Time', 'Details', 'Transaction Status', 'Paid In', 'Withdrawn', 'Balance']);
    ws.addRow(['XLS1AAA', '2026-08-01 09:00:00', 'Funds received from 2547 - BOSS', 'Completed', 2500, '', 2500]);
    ws.addRow(['XLS2BBB', '2026-08-02 09:00:00', 'Pay Bill to 888 - RENT', 'Completed', '', 1000, 1500]);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());

    const res = await attach(buffer, 'mpesa.xlsx', 'mpesa', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(res.status).toBe(201);
    expect(res.body.batch.rows).toHaveLength(2);
    expect(res.body.batch.rows.find((r) => r.type === 'income').amount).toBe(2500);
  });
});

describe('guards', () => {
  test('rejects a PDF with guidance', async () => {
    const res = await attach(Buffer.from('%PDF-1.4 fake'), 'statement.pdf', 'mpesa', 'application/pdf');
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/PDF import is not enabled/i);
  });

  test('rejects an unknown source', async () => {
    const res = await attach(Buffer.from(MPESA_CSV), 'x.csv', 'nope', 'text/csv');
    expect(res.status).toBe(400);
  });

  test('rejects an account that is not the user\'s', async () => {
    const foreign = '0123456789abcdef01234567';
    const res = await request(app)
      .post('/api/imports')
      .set('Cookie', cookie)
      .field('source', 'mpesa')
      .field('accountId', foreign)
      .attach('file', Buffer.from(MPESA_CSV), { filename: 'm.csv', contentType: 'text/csv' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Unknown account/);
  });

  test('lists available sources', async () => {
    const res = await get('/api/imports/sources');
    expect(res.body.sources.map((s) => s.key)).toEqual(expect.arrayContaining(['mpesa', 'equity']));
  });
});
