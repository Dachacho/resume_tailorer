import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { getClientUrl, isMockMode } from '../config/env.js';
import { AppError } from '../lib/errors.js';

const API_BASE_URL = 'https://api.lemonsqueezy.com/v1';
const JSON_API_CONTENT_TYPE = 'application/vnd.api+json';

export const HANDLED_WEBHOOK_EVENTS = new Set([
  'subscription_created',
  'subscription_updated',
  'subscription_cancelled',
  'subscription_expired',
]);

export interface LemonSqueezyCheckoutInput {
  userId: string;
  email: string;
}

export interface SubscriptionWebhookEvent {
  eventName: string;
  subscriptionId: string;
  status: string;
  userId?: string;
  customerId?: string;
  currentPeriodEnd: Date | null;
}

interface LemonSqueezyConfig {
  apiKey?: string;
  storeId?: string;
  variantId?: string;
  webhookSecret?: string;
}

function isConfiguredValue(value: string | undefined): value is string {
  return Boolean(
    value && value.trim().length > 0 && !value.trim().startsWith('your-')
  );
}

function getConfig(): LemonSqueezyConfig {
  return {
    apiKey: process.env.LEMONSQUEEZY_API_KEY,
    storeId: process.env.LEMONSQUEEZY_STORE_ID,
    variantId: process.env.LEMONSQUEEZY_PRO_VARIANT_ID,
    webhookSecret: process.env.LEMONSQUEEZY_WEBHOOK_SECRET,
  };
}

export function isPaymentsConfigured(): boolean {
  const config = getConfig();
  return (
    isConfiguredValue(config.apiKey) &&
    isConfiguredValue(config.storeId) &&
    isConfiguredValue(config.variantId)
  );
}

export function isPortalConfigured(): boolean {
  return isConfiguredValue(getConfig().apiKey);
}

/**
 * Only `active` and `on_trial` subscriptions grant Pro. Everything else
 * (`cancelled`, `expired`, `past_due`, `paused`, `unpaid`) stays on free.
 */
export function planForSubscriptionStatus(status: string): 'free' | 'pro' {
  return status === 'active' || status === 'on_trial' ? 'pro' : 'free';
}

async function lemonSqueezyRequest(
  path: string,
  apiKey: string,
  init: RequestInit
): Promise<unknown> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: JSON_API_CONTENT_TYPE,
      'Content-Type': JSON_API_CONTENT_TYPE,
      Authorization: `Bearer ${apiKey}`,
      ...init.headers,
    },
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error(
      `Lemon Squeezy request failed (${response.status}): ${detail.slice(0, 200)}`
    );
    throw new Error(`Lemon Squeezy request failed with ${response.status}`);
  }

  return response.json();
}

const checkoutResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      url: z.string().url(),
    }),
  }),
});

export async function createCheckoutUrl(
  input: LemonSqueezyCheckoutInput
): Promise<string> {
  if (isMockMode()) {
    return `${getClientUrl()}/pricing?mock_checkout=success`;
  }

  const config = getConfig();
  if (
    !isConfiguredValue(config.apiKey) ||
    !isConfiguredValue(config.storeId) ||
    !isConfiguredValue(config.variantId)
  ) {
    throw new AppError(400, 'Payments are not configured.');
  }

  const body = {
    data: {
      type: 'checkouts',
      attributes: {
        checkout_data: {
          email: input.email,
          custom: { user_id: input.userId },
        },
        product_options: {
          redirect_url: `${getClientUrl()}/dashboard?checkout=success`,
        },
      },
      relationships: {
        store: { data: { type: 'stores', id: config.storeId } },
        variant: { data: { type: 'variants', id: config.variantId } },
      },
    },
  };

  const payload = await lemonSqueezyRequest('/checkouts', config.apiKey, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  const parsed = checkoutResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error('Lemon Squeezy returned an unexpected checkout response');
  }

  return parsed.data.data.attributes.url;
}

const customerResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      urls: z.object({
        customer_portal: z.string().url(),
      }),
    }),
  }),
});

export async function getCustomerPortalUrl(
  customerId: string
): Promise<string> {
  if (isMockMode()) {
    return `${getClientUrl()}/pricing?mock_portal=success`;
  }

  const config = getConfig();
  if (!isConfiguredValue(config.apiKey)) {
    throw new AppError(400, 'Payments are not configured.');
  }

  const payload = await lemonSqueezyRequest(
    `/customers/${encodeURIComponent(customerId)}`,
    config.apiKey,
    { method: 'GET' }
  );

  const parsed = customerResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error(
      'Lemon Squeezy returned an unexpected customer response'
    );
  }

  return parsed.data.data.attributes.urls.customer_portal;
}

/**
 * Verifies the `X-Signature` header: hex HMAC-SHA256 of the raw request body.
 * Uses a timing-safe comparison and rejects missing or malformed signatures.
 */
export function verifyWebhookSignature(
  rawBody: Buffer,
  signature: string | undefined,
  secret: string | undefined = process.env.LEMONSQUEEZY_WEBHOOK_SECRET
): boolean {
  if (!isConfiguredValue(secret) || !signature) return false;

  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const provided = Buffer.from(signature.trim().toLowerCase(), 'hex');

  if (provided.length !== expected.length) return false;

  return timingSafeEqual(expected, provided);
}

const webhookSchema = z.object({
  meta: z.object({
    event_name: z.string().min(1),
    custom_data: z
      .object({
        user_id: z.union([z.string(), z.number()]).optional(),
      })
      .nullish(),
  }),
  data: z.object({
    id: z.union([z.string(), z.number()]),
    attributes: z.object({
      status: z.string().min(1),
      customer_id: z.union([z.string(), z.number()]).nullish(),
      renews_at: z.string().nullish(),
      ends_at: z.string().nullish(),
    }),
  }),
});

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseWebhookPayload(payload: unknown): SubscriptionWebhookEvent {
  const parsed = webhookSchema.safeParse(payload);

  if (!parsed.success) {
    throw new AppError(400, 'Malformed webhook payload.');
  }

  const { meta, data } = parsed.data;
  const rawUserId = meta.custom_data?.user_id;
  const rawCustomerId = data.attributes.customer_id;

  const event: SubscriptionWebhookEvent = {
    eventName: meta.event_name,
    subscriptionId: String(data.id),
    status: data.attributes.status,
    currentPeriodEnd:
      parseDate(data.attributes.renews_at) ??
      parseDate(data.attributes.ends_at),
  };

  if (rawUserId !== undefined) {
    event.userId = String(rawUserId);
  }

  if (rawCustomerId !== undefined && rawCustomerId !== null) {
    event.customerId = String(rawCustomerId);
  }

  return event;
}
