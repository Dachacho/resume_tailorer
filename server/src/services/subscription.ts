import { eq } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { subscriptions, users } from '../db/schema.js';
import type { Subscription } from '../db/schema.js';
import {
  planForSubscriptionStatus,
  type SubscriptionWebhookEvent,
} from './lemonsqueezy.js';

export interface SubscriptionSyncResult {
  userId: string | null;
  plan: 'free' | 'pro';
}

/**
 * Applies a subscription webhook to the subscriptions table and the user's
 * plan. Safe to replay: the subscription row is updated in place rather than
 * duplicated, and the user update is idempotent.
 */
export async function applySubscriptionEvent(
  event: SubscriptionWebhookEvent
): Promise<SubscriptionSyncResult> {
  const db = getDb();

  const existingRows = await db
    .select()
    .from(subscriptions)
    .where(
      eq(
        subscriptions.lemonSqueezySubscriptionId,
        event.subscriptionId
      )
    )
    .limit(1);

  const existing: Subscription | undefined = existingRows[0];
  const userId = event.userId ?? existing?.userId ?? null;

  if (!userId) {
    return { userId: null, plan: 'free' };
  }

  const plan =
    event.eventName === 'subscription_cancelled' ||
    event.eventName === 'subscription_expired'
      ? 'free'
      : planForSubscriptionStatus(event.status);

  if (existing) {
    await db
      .update(subscriptions)
      .set({
        status: event.status,
        plan,
        currentPeriodEnd: event.currentPeriodEnd,
      })
      .where(eq(subscriptions.id, existing.id));
  } else {
    await db
      .insert(subscriptions)
      .values({
        userId,
        lemonSqueezySubscriptionId: event.subscriptionId,
        status: event.status,
        plan,
        currentPeriodEnd: event.currentPeriodEnd,
      })
      .returning({ id: subscriptions.id });
  }

  const userUpdate: Partial<typeof users.$inferInsert> = {
    plan,
    lemonSqueezySubscriptionId: event.subscriptionId,
  };

  if (event.customerId) {
    userUpdate.lemonSqueezyCustomerId = event.customerId;
  }

  await db.update(users).set(userUpdate).where(eq(users.id, userId));

  return { userId, plan };
}
