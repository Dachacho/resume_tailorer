import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCheckoutUrl,
  getCustomerPortalUrl,
  isPaymentsConfigured,
  parseWebhookPayload,
  planForSubscriptionStatus,
  verifyWebhookSignature,
} from './lemonsqueezy.js';

const fetchMock = vi.fn();

function sign(body: string, secret: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}

const webhookBody = {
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

describe('lemonsqueezy service', () => {
  beforeEach(() => {
    vi.stubEnv('MOCK_EXTERNALS', 'false');
    vi.stubEnv('CLIENT_URL', 'http://localhost:5173');
    vi.stubEnv('LEMONSQUEEZY_API_KEY', '');
    vi.stubEnv('LEMONSQUEEZY_STORE_ID', '');
    vi.stubEnv('LEMONSQUEEZY_PRO_VARIANT_ID', '');
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('planForSubscriptionStatus', () => {
    it('maps active and on_trial to pro', () => {
      expect(planForSubscriptionStatus('active')).toBe('pro');
      expect(planForSubscriptionStatus('on_trial')).toBe('pro');
    });

    it('maps every other status to free', () => {
      for (const status of [
        'cancelled',
        'expired',
        'past_due',
        'paused',
        'unpaid',
      ]) {
        expect(planForSubscriptionStatus(status)).toBe('free');
      }
    });
  });

  describe('verifyWebhookSignature', () => {
    const secret = 'whsec_test_secret';
    const body = Buffer.from(JSON.stringify(webhookBody));

    it('accepts a correct signature', () => {
      const signature = createHmac('sha256', secret)
        .update(body)
        .digest('hex');

      expect(verifyWebhookSignature(body, signature, secret)).toBe(true);
    });

    it('rejects a signature for different content', () => {
      const signature = sign('{"other":true}', secret);

      expect(verifyWebhookSignature(body, signature, secret)).toBe(false);
    });

    it('rejects a malformed or missing signature', () => {
      expect(verifyWebhookSignature(body, 'not-hex', secret)).toBe(false);
      expect(verifyWebhookSignature(body, undefined, secret)).toBe(false);
    });

    it('rejects when no secret is configured', () => {
      const signature = sign(body.toString(), secret);
      expect(verifyWebhookSignature(body, signature, '')).toBe(false);
    });
  });

  describe('parseWebhookPayload', () => {
    it('extracts the subscription event', () => {
      const event = parseWebhookPayload(webhookBody);

      expect(event).toEqual({
        eventName: 'subscription_created',
        subscriptionId: 'sub-1',
        status: 'active',
        userId: 'user-1',
        customerId: '42',
        currentPeriodEnd: new Date('2026-06-01T00:00:00.000Z'),
      });
    });

    it('falls back to ends_at when renews_at is absent', () => {
      const event = parseWebhookPayload({
        ...webhookBody,
        meta: { event_name: 'subscription_expired' },
        data: {
          ...webhookBody.data,
          attributes: {
            status: 'expired',
            ends_at: '2026-04-01T00:00:00.000Z',
          },
        },
      });

      expect(event.currentPeriodEnd).toEqual(
        new Date('2026-04-01T00:00:00.000Z')
      );
      expect(event.userId).toBeUndefined();
    });

    it('rejects malformed payloads with a 400', () => {
      expect(() => parseWebhookPayload({ data: {} })).toThrow(
        'Malformed webhook payload.'
      );
    });
  });

  describe('createCheckoutUrl', () => {
    it('returns a local mock URL in mock mode without credentials', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');

      await expect(
        createCheckoutUrl({ userId: 'user-1', email: 'user@example.com' })
      ).resolves.toBe('http://localhost:5173/pricing?mock_checkout=success');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects when Lemon Squeezy is not configured', async () => {
      expect(isPaymentsConfigured()).toBe(false);

      await expect(
        createCheckoutUrl({ userId: 'user-1', email: 'user@example.com' })
      ).rejects.toMatchObject({
        status: 400,
        message: 'Payments are not configured.',
      });
    });

    it('sends user_id as checkout custom data and returns the URL', async () => {
      vi.stubEnv('LEMONSQUEEZY_API_KEY', 'ls-api-key');
      vi.stubEnv('LEMONSQUEEZY_STORE_ID', 'store-1');
      vi.stubEnv('LEMONSQUEEZY_PRO_VARIANT_ID', 'variant-1');
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            attributes: {
              url: 'https://store.lemonsqueezy.com/checkout/abc',
            },
          },
        }),
      });

      const url = await createCheckoutUrl({
        userId: 'user-1',
        email: 'user@example.com',
      });

      expect(url).toBe('https://store.lemonsqueezy.com/checkout/abc');
      expect(isPaymentsConfigured()).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const [requestUrl, init] = fetchMock.mock.calls[0] as [
        string,
        RequestInit,
      ];
      expect(requestUrl).toBe('https://api.lemonsqueezy.com/v1/checkouts');
      expect(init.method).toBe('POST');

      const body = JSON.parse(String(init.body)) as {
        data: {
          attributes: {
            checkout_data: { custom: { user_id: string } };
          };
          relationships: {
            store: { data: { id: string } };
            variant: { data: { id: string } };
          };
        };
      };
      expect(body.data.attributes.checkout_data.custom.user_id).toBe(
        'user-1'
      );
      expect(body.data.relationships.store.data.id).toBe('store-1');
      expect(body.data.relationships.variant.data.id).toBe('variant-1');
    });

    it('throws when Lemon Squeezy returns an unexpected response', async () => {
      vi.stubEnv('LEMONSQUEEZY_API_KEY', 'ls-api-key');
      vi.stubEnv('LEMONSQUEEZY_STORE_ID', 'store-1');
      vi.stubEnv('LEMONSQUEEZY_PRO_VARIANT_ID', 'variant-1');
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({ data: { attributes: {} } }),
      });

      await expect(
        createCheckoutUrl({ userId: 'user-1', email: 'user@example.com' })
      ).rejects.toThrow('unexpected checkout response');
    });
  });

  describe('getCustomerPortalUrl', () => {
    it('returns a local mock URL in mock mode', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');

      await expect(getCustomerPortalUrl('customer-1')).resolves.toBe(
        'http://localhost:5173/pricing?mock_portal=success'
      );
    });

    it('returns the customer portal URL', async () => {
      vi.stubEnv('LEMONSQUEEZY_API_KEY', 'ls-api-key');
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            attributes: {
              urls: {
                customer_portal:
                  'https://store.lemonsqueezy.com/billing?token=abc',
              },
            },
          },
        }),
      });

      await expect(getCustomerPortalUrl('customer-1')).resolves.toBe(
        'https://store.lemonsqueezy.com/billing?token=abc'
      );
      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        'https://api.lemonsqueezy.com/v1/customers/customer-1'
      );
    });
  });
});
