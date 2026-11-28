import { describe, it, expect } from 'vitest';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';
import { auth, type AuthRequest } from './auth.js';
import { signToken } from '../lib/jwt.js';

function createTestApp() {
  const app = express();
  app.use(cookieParser());

  app.get('/protected', auth, (req, res) => {
    const authReq = req as AuthRequest;
    res.json({ userId: authReq.userId });
  });

  return app;
}

describe('auth middleware', () => {
  const app = createTestApp();
  const testUserId = 'user-test-123';

  it('should reject requests without Authorization header', async () => {
    const res = await request(app).get('/protected');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Missing token');
  });

  it('should reject requests with invalid Authorization format', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'InvalidFormat token');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Missing token');
  });

  it('should reject requests with invalid token', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer invalid-token');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid token');
  });

  it('should reject an expired token', async () => {
    const token = signToken(testUserId, '-1s');

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid token');
  });

  it('should allow requests with valid token and set userId', async () => {
    const token = signToken(testUserId);

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.userId).toBe(testUserId);
  });

  it('should accept a valid token from the token cookie', async () => {
    const token = signToken(testUserId);

    const res = await request(app)
      .get('/protected')
      .set('Cookie', [`token=${token}`]);

    expect(res.status).toBe(200);
    expect(res.body.userId).toBe(testUserId);
  });

  it('should reject an invalid token cookie', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Cookie', ['token=not-a-jwt']);

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid token');
  });

  it('should prefer the Bearer header over the cookie', async () => {
    const cookieToken = signToken('cookie-user');
    const headerToken = signToken(testUserId);

    const res = await request(app)
      .get('/protected')
      .set('Cookie', [`token=${cookieToken}`])
      .set('Authorization', `Bearer ${headerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.userId).toBe(testUserId);
  });
});
