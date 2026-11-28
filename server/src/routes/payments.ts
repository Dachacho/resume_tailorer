import { Router, type NextFunction, type Request, type Response } from 'express';
import { eq } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { users } from '../db/schema.js';
import { isMockMode } from '../config/env.js';
import { asyncHandler } from '../lib/async-handler.js';
import { AppError } from '../lib/errors.js';
import { auth, type AuthRequest } from '../middleware/auth.js';
import {
  createCheckoutUrl,
  getCustomerPortalUrl,
  HANDLED_WEBHOOK_EVENTS,
  isPaymentsConfigured,
  isPortalConfigured,
  parseWebhookPayload,
  verifyWebhookSignature,
} from '../services/lemonsqueezy.js';
import { applySubscriptionEvent } from '../services/subscription.js';

const router = Router();

const NOT_CONFIGURED_MESSAGE =
  'Payments are not configured. Add Lemon Squeezy credentials to enable checkout.';

router.post(
  '/create-checkout',
  auth,
  asyncHandler(async (req, res) => {
    const { userId } = req as AuthRequest;

    if (!isMockMode() && !isPaymentsConfigured()) {
      throw new AppError(400, NOT_CONFIGURED_MESSAGE);
    }

    const rows = await getDb()
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const user = rows[0];

    if (!user) {
      throw new AppError(404, 'User not found');
    }

    // In local demo mode there is no real checkout or webhook, so complete the
    // upgrade immediately to keep the UI state consistent after the redirect.
    if (isMockMode()) {
      await getDb()
        .update(users)
        .set({
          plan: 'pro',
          lemonSqueezyCustomerId: 'mock-customer',
          lemonSqueezySubscriptionId: 'mock-subscription',
        })
        .where(eq(users.id, userId));
    }

    try {
      const url = await createCheckoutUrl({ userId, email: user.email });
      res.json({ url });
    } catch (error) {
      if (error instanceof AppError) throw error;

      const reason = error instanceof Error ? error.message : 'unknown error';
      console.error('Checkout creation failed:', reason);
      throw new AppError(500, 'Could not create checkout. Please try again.');
    }
  })
);

router.post(
  '/portal',
  auth,
  asyncHandler(async (req, res) => {
    const { userId } = req as AuthRequest;

    if (!isMockMode() && !isPortalConfigured()) {
      throw new AppError(400, NOT_CONFIGURED_MESSAGE);
    }

    const rows = await getDb()
      .select({
        customerId: users.lemonSqueezyCustomerId,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const user = rows[0];

    if (!user) {
      throw new AppError(404, 'User not found');
    }

    if (!user.customerId && !isMockMode()) {
      throw new AppError(
        400,
        'No subscription found. Subscribe to Pro first.'
      );
    }

    try {
      const url = await getCustomerPortalUrl(user.customerId ?? 'mock');
      res.json({ url });
    } catch (error) {
      if (error instanceof AppError) throw error;

      const reason = error instanceof Error ? error.message : 'unknown error';
      console.error('Portal request failed:', reason);
      throw new AppError(
        500,
        'Could not open the billing portal. Please try again.'
      );
    }
  })
);

/**
 * Raw-body webhook handler. Mounted in app.ts before express.json so the HMAC
 * is computed over the exact bytes Lemon Squeezy signed.
 */
export async function paymentsWebhookHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : null;

    if (!rawBody) {
      res.status(400).json({ error: 'Malformed webhook payload.' });
      return;
    }

    const signature = req.header('X-Signature') ?? undefined;

    if (!verifyWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }

    let payload: unknown;

    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      res.status(400).json({ error: 'Malformed webhook payload.' });
      return;
    }

    const event = parseWebhookPayload(payload);

    if (!HANDLED_WEBHOOK_EVENTS.has(event.eventName)) {
      res.json({ received: true });
      return;
    }

    await applySubscriptionEvent(event);
    res.json({ received: true });
  } catch (error) {
    next(error);
  }
}

export { router as paymentsRouter };
