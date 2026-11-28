import { and, eq, lt, or, sql } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { users, type User } from '../db/schema.js';
import { FREE_MONTHLY_LIMIT } from './constants.js';
import { AppError, UsageLimitError } from './errors.js';

export { FREE_MONTHLY_LIMIT };

export type UsageUser = Pick<
  User,
  'id' | 'plan' | 'tailorsUsedThisMonth' | 'tailorResetDate'
>;

export interface UsageSnapshot {
  userId: string;
  plan: 'free' | 'pro';
  usedThisMonth: number;
  limit: number;
  resetDate: Date | null;
}

/**
 * The reset timestamp marks the start of the next billing month. A null value
 * means the account has never been cycled, which counts as due for a reset.
 */
export function needsMonthlyReset(
  resetDate: Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (!resetDate) return true;
  return resetDate.getTime() <= now.getTime();
}

export function startOfNextMonth(now: Date = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)
  );
}

/**
 * Resets the counter when the stored reset date has passed and returns the
 * effective usage for the current month.
 */
export async function syncMonthlyUsage(
  user: UsageUser,
  now: Date = new Date()
): Promise<number> {
  if (!needsMonthlyReset(user.tailorResetDate, now)) {
    return user.tailorsUsedThisMonth;
  }

  await getDb()
    .update(users)
    .set({
      tailorsUsedThisMonth: 0,
      tailorResetDate: startOfNextMonth(now),
    })
    .where(eq(users.id, user.id));

  return 0;
}

export async function loadUsage(userId: string): Promise<UsageSnapshot | null> {
  const rows = await getDb()
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const user = rows[0];
  if (!user) return null;

  const usedThisMonth = await syncMonthlyUsage(user);

  return {
    userId: user.id,
    plan: user.plan === 'pro' ? 'pro' : 'free',
    usedThisMonth,
    limit: FREE_MONTHLY_LIMIT,
    resetDate: user.tailorResetDate,
  };
}

/**
 * Checks the free monthly quota before an AI call. Pro users are unlimited.
 * Throws a 403 `UsageLimitError` when the quota is exhausted.
 */
export async function enforceUsageLimit(userId: string): Promise<UsageSnapshot> {
  const usage = await loadUsage(userId);

  if (!usage) {
    throw new AppError(404, 'User not found');
  }

  if (usage.plan === 'pro') return usage;

  if (usage.usedThisMonth >= FREE_MONTHLY_LIMIT) {
    throw new UsageLimitError();
  }

  return usage;
}

/**
 * Atomically increments the monthly counter. The guarded WHERE clause means a
 * concurrent request that already consumed the last free slot cannot push the
 * counter past the limit.
 */
export async function incrementUsage(userId: string): Promise<number> {
  const rows = await getDb()
    .update(users)
    .set({
      tailorsUsedThisMonth: sql<number>`${users.tailorsUsedThisMonth} + 1`,
    })
    .where(
      and(
        eq(users.id, userId),
        or(
          eq(users.plan, 'pro'),
          lt(users.tailorsUsedThisMonth, FREE_MONTHLY_LIMIT)
        )
      )
    )
    .returning({ tailorsUsedThisMonth: users.tailorsUsedThisMonth });

  return rows[0]?.tailorsUsedThisMonth ?? 0;
}
