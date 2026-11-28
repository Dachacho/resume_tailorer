import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { signToken } from '../lib/jwt.js';
import { createDbMock, type DbMock } from '../test/db-mock.js';

const { mockGetDb, applySubscriptionEventMock } = vi.hoisted(() => ({
  mockGetDb: vi.fn(),
  applySubscriptionEventMock: vi.fn(),
}));

vi.mock('../db/index.js', () => ({
  getDb: mockGetDb,
  closeDb: vi.fn(),
}));

vi.mock('../services/subscription.js', () => ({
  applySubscriptionEvent: applySubscriptionEventMock,
}));

const authHeader = `Bearer ${signToken('user-1')}`;
const webhookSecret = 'whsec_test_secret';

const subscriptionPayload = {
  meta: {
    event_name: 'subscription_created',
    custom_data: { user_id: 'user-1' },
  },
  data: {
    id: 'sub-1',
    attributes: {
      status: 'active',
      customer_id: 42,
      renews_at: '2026-06-01T00:00:00.000Z',
      ends_at: null,
    },
  },
};

function sign(body: string): string {
  return createHmac('sha256', webhookSecret).update(body).digest('hex');
}

describe('payments routes', () => {
  const app = createApp();
  let dbMock: DbMock;

  beforeEach(() => {
    dbMock = createDbMock();
    mockGetDb.mockReturnValue(dbMock.db);
    vi.stubEnv('MOCK_EXTERNALS', 'false');
    vi.stubEnv('CLIENT_URL', 'http://localhost:5173');
    vi.stubEnv('LEMONSQUEEZY_API_KEY', '');
    vi.stubEnv('LEMONSQUEEZY_STORE_ID', '');
    vi.stubEnv('LEMONSQUEEZY_PRO_VARIANT_ID', '');
    vi.stubEnv('LEMONSQUEEZY_WEBHOOK_SECRET', webhookSecret);
    applySubscriptionEventMock.mockResolvedValue({
      userId: 'user-1',
      plan: 'pro',
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('POST /api/payments/create-checkout', () => {
    it('requires authentication', async () => {
      const res = await request(app).post('/api/payments/create-checkout');
      expect(res.status).toBe(401);
    });

    it('returns a clear 400 when payments are not configured', async () => {
      const res = await request(app)
        .post('/api/payments/create-checkout')
        .set('Authorization', authHeader);

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Payments are not configured');
      expect(dbMock.select).not.toHaveBeenCalled();
    });

    it('returns a mock checkout URL in mock mode', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');
      dbMock.queueSelect([{ email: 'user@example.com' }]);
      dbMock.queueUpdate([{ id: 'user-1' }]);

      const res = await request(app)
        .post('/api/payments/create-checkout')
        .set('Authorization', authHeader);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        url: 'http://localhost:5173/pricing?mock_checkout=success',
      });
      expect(dbMock.updateSetCalls).toContainEqual(
        expect.objectContaining({ plan: 'pro' })
      );
    });

    it('returns 404 when the authenticated user no longer exists', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');
      dbMock.queueSelect([]);

      const res = await request(app)
        .post('/api/payments/create-checkout')
        .set('Authorization', authHeader);

      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/payments/portal', () => {
    it('requires authentication', async () => {
      const res = await request(app).post('/api/payments/portal');
      expect(res.status).toBe(401);
    });

    it('returns a clear 400 when payments are not configured', async () => {
      const res = await request(app)
        .post('/api/payments/portal')
        .set('Authorization', authHeader);

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Payments are not configured');
    });

    it('returns 400 when the user has no Lemon Squeezy customer id', async () => {
      vi.stubEnv('LEMONSQUEEZY_API_KEY', 'ls-api-key');
      dbMock.queueSelect([{ customerId: null }]);

      const res = await request(app)
        .post('/api/payments/portal')
        .set('Authorization', authHeader);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe(
        'No subscription found. Subscribe to Pro first.'
      );
    });

    it('returns a mock portal URL in mock mode without a subscription', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');
      dbMock.queueSelect([{ customerId: null }]);

      const res = await request(app)
        .post('/api/payments/portal')
        .set('Authorization', authHeader);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        url: 'http://localhost:5173/pricing?mock_portal=success',
      });
    });
  });

  describe('POST /api/payments/webhook', () => {
    it('rejects an invalid signature with 401', async () => {
      const body = JSON.stringify(subscriptionPayload);

      const res = await request(app)
        .post('/api/payments/webhook')
        .set('Content-Type', 'application/json')
        .set('X-Signature', 'deadbeef')
        .send(body);

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Invalid signature');
      expect(applySubscriptionEventMock).not.toHaveBeenCalled();
    });

    it('rejects a missing signature with 401', async () => {
      const res = await request(app)
        .post('/api/payments/webhook')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(subscriptionPayload));

      expect(res.status).toBe(401);
    });

    it('accepts a signed subscription_created event', async () => {
      const body = JSON.stringify(subscriptionPayload);

      const res = await request(app)
        .post('/api/payments/webhook')
        .set('Content-Type', 'application/json')
        .set('X-Signature', sign(body))
        .send(body);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ received: true });
      expect(applySubscriptionEventMock).toHaveBeenCalledWith(
        expect.objectContaining({
          eventName: 'subscription_created',
          subscriptionId: 'sub-1',
          status: 'active',
          userId: 'user-1',
        })
      );
    });

    it('rejects a signed but malformed payload with 400', async () => {
      const body = JSON.stringify({ meta: { event_name: 'subscription_created' } });

      const res = await request(app)
        .post('/api/payments/webhook')
        .set('Content-Type', 'application/json')
        .set('X-Signature', sign(body))
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Malformed webhook payload.');
    });

    it('ignores unhandled event types after verifying the signature', async () => {
      const body = JSON.stringify({
        meta: { event_name: 'order_created' },
        data: { id: 'order-1', attributes: { status: 'paid' } },
      });

      const res = await request(app)
        .post('/api/payments/webhook')
        .set('Content-Type', 'application/json')
        .set('X-Signature', sign(body))
        .send(body);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ received: true });
      expect(applySubscriptionEventMock).not.toHaveBeenCalled();
    });
  });
});
