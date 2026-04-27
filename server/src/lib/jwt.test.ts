import { describe, it, expect } from 'vitest';
import { signToken, verifyToken } from './jwt.js';

describe('JWT utilities', () => {
  const testUserId = 'user-123-abc';

  describe('signToken', () => {
    it('should create a valid JWT token', () => {
      const token = signToken(testUserId);
      
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });

    it('should create different tokens for different users', () => {
      const token1 = signToken('user-1');
      const token2 = signToken('user-2');
      
      expect(token1).not.toBe(token2);
    });
  });

  describe('verifyToken', () => {
    it('should verify a valid token and return userId', () => {
      const token = signToken(testUserId);
      const payload = verifyToken(token);
      
      expect(payload.userId).toBe(testUserId);
    });

    it('should throw on invalid token', () => {
      expect(() => verifyToken('invalid-token')).toThrow();
    });

    it('should throw on tampered token', () => {
      const token = signToken(testUserId);
      const tamperedToken = token.slice(0, -5) + 'xxxxx';
      
      expect(() => verifyToken(tamperedToken)).toThrow();
    });
  });
});
