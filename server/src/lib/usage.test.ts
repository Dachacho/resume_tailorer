import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  enforceUsageLimit,
  incrementUsage,
  loadUsage,
  needsMonthlyReset,
  startOfNextMonth,
  syncMonthlyUsage,
} from './usage.js';
import { UsageLimitError } from './errors.js';
import {
  createDbMock,
  createUserRow,
  type DbMock,
} from '../test/db-mock.js';

const { mockGetDb } = vi.hoisted(() => ({ mockGetDb: vi.fn() }));

vi.mock('../db/index.js', () => ({
  getDb: mockGetDb,
  closeDb: vi.fn(),
}));

describe('usage utilities', () => {
  let dbMock: DbMock;

  beforeEach(() => {
    dbMock = createDbMock();
    mockGetDb.mockReturnValue(dbMock.db);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('needsMonthlyReset', () => {
    it('treats a missing reset date as due', () => {
      expect(needsMonthlyReset(null)).toBe(true);
    });

    it('returns false before the reset date', () => {
      const now = new Date('2026-05-15T00:00:00.000Z');
      const resetDate = new Date('2026-06-01T00:00:00.000Z');
      expect(needsMonthlyReset(resetDate, now)).toBe(false);
    });

    it('returns true on or after the reset date', () => {
      const now = new Date('2026-06-01T00:00:00.000Z');
      expect(needsMonthlyReset(now, now)).toBe(true);
      expect(
        needsMonthlyReset(new Date('2026-05-01T00:00:00.000Z'), now)
      ).toBe(true);
    });
  });

  describe('startOfNextMonth', () => {
    it('returns the first day of the following month in UTC', () => {
      const result = startOfNextMonth(
        new Date('2026-12-20T15:30:00.000Z')
      );
      expect(result.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    });
  });

  describe('syncMonthlyUsage', () => {
    it('keeps the count when the reset date is in the future', async () => {
      const user = {
        id: 'user-1',
        plan: 'free',
        tailorsUsedThisMonth: 2,
        tailorResetDate: new Date('2999-01-01T00:00:00.000Z'),
      };

      await expect(syncMonthlyUsage(user)).resolves.toBe(2);
      expect(dbMock.update).not.toHaveBeenCalled();
    });

    it('zeroes the count and stores the next reset date when due', async () => {
      const user = {
        id: 'user-1',
        plan: 'free',
        tailorsUsedThisMonth: 3,
        tailorResetDate: new Date('2020-01-01T00:00:00.000Z'),
      };
      dbMock.queueUpdate([]);

      await expect(syncMonthlyUsage(user)).resolves.toBe(0);
      expect(dbMock.updateSetCalls[0]).toMatchObject({
        tailorsUsedThisMonth: 0,
        tailorResetDate: expect.any(Date),
      });
    });
  });

  describe('loadUsage', () => {
    it('returns null for an unknown user', async () => {
      dbMock.queueSelect([]);
      await expect(loadUsage('missing')).resolves.toBeNull();
    });

    it('returns the effective usage for the month', async () => {
      dbMock.queueSelect([createUserRow({ tailorsUsedThisMonth: 1 })]);

      const usage = await loadUsage('user-1');

      expect(usage).toMatchObject({
        userId: 'user-1',
        plan: 'free',
        usedThisMonth: 1,
        limit: 3,
      });
    });
  });

  describe('enforceUsageLimit', () => {
    it('allows a free user under the limit', async () => {
      dbMock.queueSelect([createUserRow({ tailorsUsedThisMonth: 2 })]);

      const usage = await enforceUsageLimit('user-1');

      expect(usage.usedThisMonth).toBe(2);
    });

    it('throws the exact limit message at the limit', async () => {
      dbMock.queueSelect([createUserRow({ tailorsUsedThisMonth: 3 })]);
      dbMock.queueSelect([createUserRow({ tailorsUsedThisMonth: 3 })]);

      await expect(enforceUsageLimit('user-1')).rejects.toThrow(
        new UsageLimitError()
      );
      await expect(enforceUsageLimit('user-1')).rejects.toThrow(
        'Free plan limit reached (3/month). Upgrade to Pro for unlimited.'
      );
    });

    it('allows pro users regardless of usage', async () => {
      dbMock.queueSelect([
        createUserRow({ plan: 'pro', tailorsUsedThisMonth: 99 }),
      ]);

      const usage = await enforceUsageLimit('user-1');

      expect(usage.plan).toBe('pro');
    });

    it('resets an exhausted counter from a previous month', async () => {
      dbMock.queueSelect([
        createUserRow({
          tailorsUsedThisMonth: 3,
          tailorResetDate: new Date('2020-01-01T00:00:00.000Z'),
        }),
      ]);
      dbMock.queueUpdate([]);

      const usage = await enforceUsageLimit('user-1');

      expect(usage.usedThisMonth).toBe(0);
    });

    it('throws a 404 for an unknown user', async () => {
      dbMock.queueSelect([]);

      await expect(enforceUsageLimit('missing')).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  describe('incrementUsage', () => {
    it('returns the incremented counter', async () => {
      dbMock.queueUpdate([{ tailorsUsedThisMonth: 2 }]);

      await expect(incrementUsage('user-1')).resolves.toBe(2);
      expect(dbMock.update).toHaveBeenCalledTimes(1);
    });
  });
});
