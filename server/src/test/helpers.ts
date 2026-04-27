import { createApp } from '../app.js';
import { signToken } from '../lib/jwt.js';

export function getTestApp() {
  return createApp();
}

export function createTestToken(userId: string) {
  return signToken(userId);
}

export function createMockUser(overrides = {}) {
  return {
    id: 'test-user-id-123',
    googleId: 'google-123',
    email: 'test@example.com',
    name: 'Test User',
    avatarUrl: 'https://example.com/avatar.jpg',
    plan: 'free' as const,
    tailorsUsedThisMonth: 0,
    tailorResetDate: null,
    lemonSqueezyCustomerId: null,
    lemonSqueezySubscriptionId: null,
    createdAt: new Date(),
    ...overrides,
  };
}
