import request from 'supertest';
import { createApp } from '../src/app.js';

describe('Phase 0 smoke test', () => {
  const app = createApp();

  test('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('finances-server');
  });

  test('unknown /api route returns a JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Not found/);
  });
});
