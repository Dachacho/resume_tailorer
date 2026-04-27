import { beforeAll, afterAll, beforeEach } from 'vitest';
import 'dotenv/config';

// Set test environment
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-for-testing-only-32chars';

beforeAll(async () => {
  // Global setup before all tests
});

afterAll(async () => {
  // Global cleanup after all tests
});

beforeEach(async () => {
  // Reset state before each test if needed
});
