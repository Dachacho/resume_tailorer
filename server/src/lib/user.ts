import type { User } from '../db/schema.js';
import { FREE_MONTHLY_LIMIT } from './constants.js';

export type Plan = 'free' | 'pro';

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  plan: Plan;
  tailorsUsedThisMonth: number;
  tailorLimit: number;
  createdAt?: string;
}

function normalizePlan(plan: string): Plan {
  return plan === 'pro' ? 'pro' : 'free';
}

/**
 * Shapes a database row into the contract `User`. `overrideUsage` lets the
 * caller supply a freshly reset monthly count without a second query.
 */
export function toPublicUser(
  user: User,
  overrideUsage?: number
): PublicUser {
  const publicUser: PublicUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    plan: normalizePlan(user.plan),
    tailorsUsedThisMonth:
      overrideUsage ?? user.tailorsUsedThisMonth,
    tailorLimit: FREE_MONTHLY_LIMIT,
  };

  if (user.createdAt) {
    publicUser.createdAt = user.createdAt.toISOString();
  }

  return publicUser;
}
