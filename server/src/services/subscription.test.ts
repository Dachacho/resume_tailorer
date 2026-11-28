import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applySubscriptionEvent } from './subscription.js';
import type { SubscriptionWebhookEvent } from './lemonsqueezy.js';
import {
  createDbMock,
  type DbMock,
} from '../test/db-mock.js';

const { mockGetDb } = vi.hoisted(() => ({ mockGetDb: vi.fn() }));

vi.mock('../db/index.js', () => ({
  getDb: mockGetDb,
  closeDb: vi.fn(),
}));

function createEvent(
  overrides: Partial<SubscriptionWebhookEvent> = {}
): SubscriptionWebhookEvent {
  return {
    eventName: 'subscription_created',
    subscriptionId: 'sub-1',
    status: 'active',
    userId: 'user-1',
    customerId: 'customer-1',
    currentPeriodEnd: new Date('2026-06-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('subscription sync', () => {
  let dbMock: DbMock;

  beforeEach(() => {
    dbMock = createDbMock();
    mockGetDb.mockReturnValue(dbMock.db);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('creates a subscription and upgrades the user for active status', async () => {
    dbMock.queueSelect([]);
    dbMock.queueInsert([{ id: 'sub-row-1' }]);
    dbMock.queueUpdate([]);

    const result = await applySubscriptionEvent(createEvent());

    expect(result).toEqual({ userId: 'user-1', plan: 'pro' });
    expect(dbMock.insertValuesCalls[0]).toMatchObject({
      userId: 'user-1',
      lemonSqueezySubscriptionId: 'sub-1',
      status: 'active',
      plan: 'pro',
    });
    expect(dbMock.updateSetCalls[0]).toMatchObject({
      plan: 'pro',
      lemonSqueezySubscriptionId: 'sub-1',
      lemonSqueezyCustomerId: 'customer-1',
    });
  });

  it('treats on_trial as pro', async () => {
    dbMock.queueSelect([]);
    dbMock.queueInsert([{ id: 'sub-row-1' }]);
    dbMock.queueUpdate([]);

    const result = await applySubscriptionEvent(
      createEvent({ status: 'on_trial' })
    );

    expect(result.plan).toBe('pro');
    expect(dbMock.updateSetCalls[0]).toMatchObject({ plan: 'pro' });
  });

  it('downgrades the user when the subscription is cancelled', async () => {
    dbMock.queueSelect([
      {
        id: 'sub-row-1',
        userId: 'user-1',
        lemonSqueezySubscriptionId: 'sub-1',
        status: 'active',
        plan: 'pro',
        currentPeriodEnd: null,
      },
    ]);
    dbMock.queueUpdate([]);
    dbMock.queueUpdate([]);

    const result = await applySubscriptionEvent(
      createEvent({ eventName: 'subscription_cancelled', status: 'cancelled' })
    );

    expect(result).toEqual({ userId: 'user-1', plan: 'free' });
    expect(dbMock.insert).not.toHaveBeenCalled();
    expect(dbMock.updateSetCalls[0]).toMatchObject({
      status: 'cancelled',
      plan: 'free',
    });
    expect(dbMock.updateSetCalls[1]).toMatchObject({ plan: 'free' });
  });

  it('downgrades on cancelled even if the payload status is still active', async () => {
    dbMock.queueSelect([]);
    dbMock.queueInsert([{ id: 'sub-row-3' }]);
    dbMock.queueUpdate([]);

    const result = await applySubscriptionEvent(
      createEvent({
        eventName: 'subscription_cancelled',
        subscriptionId: 'sub-3',
        status: 'active',
      })
    );

    expect(result.plan).toBe('free');
    expect(dbMock.updateSetCalls[0]).toMatchObject({ plan: 'free' });
  });

  it('downgrades on expired status', async () => {
    dbMock.queueSelect([]);
    dbMock.queueInsert([{ id: 'sub-row-2' }]);
    dbMock.queueUpdate([]);

    const result = await applySubscriptionEvent(
      createEvent({
        eventName: 'subscription_expired',
        subscriptionId: 'sub-2',
        status: 'expired',
      })
    );

    expect(result.plan).toBe('free');
    expect(dbMock.updateSetCalls[0]).toMatchObject({ plan: 'free' });
  });

  it('downgrades on past_due, paused, and unpaid updates', async () => {
    for (const status of ['past_due', 'paused', 'unpaid']) {
      dbMock.queueSelect([]);
      dbMock.queueInsert([{ id: `sub-${status}` }]);
      dbMock.queueUpdate([]);

      const result = await applySubscriptionEvent(
        createEvent({
          eventName: 'subscription_updated',
          subscriptionId: `sub-${status}`,
          status,
        })
      );

      expect(result.plan).toBe('free');
    }
  });

  it('is idempotent when the same event is replayed', async () => {
    const existingSubscription = {
      id: 'sub-row-1',
      userId: 'user-1',
      lemonSqueezySubscriptionId: 'sub-1',
      status: 'active',
      plan: 'pro',
      currentPeriodEnd: null,
    };
    dbMock.queueSelect([existingSubscription]);
    dbMock.queueSelect([existingSubscription]);
    dbMock.queueUpdate([]);
    dbMock.queueUpdate([]);
    dbMock.queueUpdate([]);
    dbMock.queueUpdate([]);

    await applySubscriptionEvent(
      createEvent({ eventName: 'subscription_updated', status: 'active' })
    );
    await applySubscriptionEvent(
      createEvent({ eventName: 'subscription_updated', status: 'active' })
    );

    expect(dbMock.insert).not.toHaveBeenCalled();
    expect(dbMock.update).toHaveBeenCalledTimes(4);
  });

  it('resolves the user from an existing subscription when custom data is missing', async () => {
    dbMock.queueSelect([
      {
        id: 'sub-row-1',
        userId: 'resolved-user',
        lemonSqueezySubscriptionId: 'sub-1',
        status: 'active',
        plan: 'pro',
        currentPeriodEnd: null,
      },
    ]);
    dbMock.queueUpdate([]);
    dbMock.queueUpdate([]);

    const result = await applySubscriptionEvent(
      createEvent({ userId: undefined, eventName: 'subscription_updated' })
    );

    expect(result.userId).toBe('resolved-user');
  });

  it('ignores events for unknown users without throwing', async () => {
    dbMock.queueSelect([]);

    const result = await applySubscriptionEvent(
      createEvent({ userId: undefined })
    );

    expect(result).toEqual({ userId: null, plan: 'free' });
    expect(dbMock.insert).not.toHaveBeenCalled();
    expect(dbMock.update).not.toHaveBeenCalled();
  });
});
