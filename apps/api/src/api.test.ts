import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from './app';

describe('API security & contract checks', () => {
  const app = createApp();

  it('rejects unauthenticated access to protected admin routes', async () => {
    const sites = await request(app).get('/api/v1/sites');
    expect(sites.status).toBe(401);

    const accounts = await request(app).get('/api/v1/accounts');
    expect(accounts.status).toBe(401);

    const carts = await request(app).get('/api/v1/carts');
    expect(carts.status).toBe(401);

    const convs = await request(app).get('/api/v1/conversations');
    expect(convs.status).toBe(401);

    const analytics = await request(app).get('/api/v1/analytics');
    expect(analytics.status).toBe(401);

    const settings = await request(app).get('/api/v1/settings');
    expect(settings.status).toBe(401);
  });

  it('rejects push cart ingest without X-API-Key header', async () => {
    const res = await request(app)
      .post('/api/v1/ingest/cart')
      .send({ externalCartId: 'c1', phone: '9876543210', items: [], cartTotal: 100 });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/X-API-Key/i);
  });

  it('rejects push order-complete without X-API-Key header', async () => {
    const res = await request(app)
      .post('/api/v1/ingest/order-complete')
      .send({ externalCartId: 'c1' });
    expect(res.status).toBe(401);
  });

  it('rejects Meta webhook GET verification when token mismatches', async () => {
    const res = await request(app)
      .get('/api/v1/webhooks/meta')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong', 'hub.challenge': 'abc' });
    expect(res.status).toBe(403);
  });

  it('returns 404 for unknown endpoints', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
  });
});
