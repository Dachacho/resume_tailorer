import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { signToken } from '../lib/jwt.js';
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

function getCookie(
  setCookie: string | string[] | undefined,
  name: string
): string | undefined {
  if (!setCookie) return undefined;
  const headers = Array.isArray(setCookie) ? setCookie : [setCookie];
  const match = headers.find((header) => header.startsWith(`${name}=`));
  if (!match) return undefined;

  return match.split(';')[0]?.slice(name.length + 1);
}

describe('auth routes', () => {
  const app = createApp();
  let dbMock: DbMock;

  beforeEach(() => {
    dbMock = createDbMock();
    mockGetDb.mockReturnValue(dbMock.db);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('POST /api/auth/dev', () => {
    it('returns 404 when mock mode is disabled', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'false');

      const res = await request(app).post('/api/auth/dev').send({});

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Not found');
      expect(dbMock.select).not.toHaveBeenCalled();
    });

    it('creates a demo user, sets an httpOnly cookie, and returns the user', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');
      const user = createUserRow({
        id: 'demo-user',
        email: 'demo@resumetailorer.local',
      });
      dbMock.queueSelect([]);
      dbMock.queueInsert([user]);

      const res = await request(app).post('/api/auth/dev').send({});

      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe('demo-user');
      expect(res.body.user.tailorLimit).toBe(3);

      const cookie = getCookie(res.headers['set-cookie'], 'token');
      expect(cookie).toBeDefined();
      expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');
      expect(res.headers['set-cookie']?.[0]).toContain('SameSite=Lax');

      const inserted = dbMock.insertValuesCalls[0] as Record<string, unknown>;
      expect(inserted.email).toBe('demo@resumetailorer.local');
      expect(inserted.googleId).toBe('dev:demo@resumetailorer.local');
    });

    it('reuses an existing demo user instead of inserting again', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');
      const user = createUserRow({ id: 'existing-user' });
      dbMock.queueSelect([user]);

      const res = await request(app)
        .post('/api/auth/dev')
        .send({ email: 'user@example.com' });

      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe('existing-user');
      expect(dbMock.insert).not.toHaveBeenCalled();
    });

    it('rejects an invalid email', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');

      const res = await request(app)
        .post('/api/auth/dev')
        .send({ email: 'not-an-email' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Invalid email address.');
    });

    it('stays disabled when NODE_ENV is production even with the flag', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');
      vi.stubEnv('NODE_ENV', 'production');

      const res = await request(app).post('/api/auth/dev').send({});

      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/auth/me', () => {
    it('requires authentication', async () => {
      const res = await request(app).get('/api/auth/me');

      expect(res.status).toBe(401);
    });

    it('returns the contract user including tailorLimit', async () => {
      const user = createUserRow({
        id: 'user-1',
        tailorsUsedThisMonth: 2,
      });
      dbMock.queueSelect([user]);

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${signToken('user-1')}`);

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        id: 'user-1',
        email: 'user@example.com',
        plan: 'free',
        tailorsUsedThisMonth: 2,
        tailorLimit: 3,
      });
      expect(res.body.user.createdAt).toBe('2026-01-01T00:00:00.000Z');
      expect(dbMock.update).not.toHaveBeenCalled();
    });

    it('resets usage when the monthly reset date has passed', async () => {
      const user = createUserRow({
        tailorsUsedThisMonth: 3,
        tailorResetDate: new Date('2020-01-01T00:00:00.000Z'),
      });
      dbMock.queueSelect([user]);
      dbMock.queueUpdate([]);

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${signToken('user-1')}`);

      expect(res.status).toBe(200);
      expect(res.body.user.tailorsUsedThisMonth).toBe(0);
      expect(dbMock.updateSetCalls[0]).toMatchObject({
        tailorsUsedThisMonth: 0,
        tailorResetDate: expect.any(Date),
      });
    });

    it('returns 404 when the authenticated user no longer exists', async () => {
      dbMock.queueSelect([]);

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${signToken('deleted-user')}`);

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('User not found');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('clears the auth cookie', async () => {
      const res = await request(app).post('/api/auth/logout');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
      const cookieHeader = res.headers['set-cookie']?.[0];
      expect(cookieHeader).toContain('token=;');
      expect(cookieHeader).toContain('HttpOnly');
    });
  });

  describe('GET /api/auth/google', () => {
    it('returns 400 when Google OAuth is not configured', async () => {
      vi.stubEnv('GOOGLE_CLIENT_ID', '');
      vi.stubEnv('GOOGLE_CLIENT_SECRET', '');

      const res = await request(app).get('/api/auth/google');

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Google OAuth is not configured');
    });

    it('sets a signed state cookie and redirects to Google', async () => {
      vi.stubEnv('GOOGLE_CLIENT_ID', 'test-client-id');
      vi.stubEnv('GOOGLE_CLIENT_SECRET', 'test-client-secret');

      const res = await request(app).get('/api/auth/google');

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('accounts.google.com');
      expect(res.headers.location).toContain('state=');
      expect(getCookie(res.headers['set-cookie'], 'oauth_state')).toBeDefined();
    });
  });

  describe('GET /api/auth/google/callback state checks', () => {
    beforeEach(() => {
      vi.stubEnv('GOOGLE_CLIENT_ID', 'test-client-id');
      vi.stubEnv('GOOGLE_CLIENT_SECRET', 'test-client-secret');
      vi.stubEnv('CLIENT_URL', 'http://localhost:5173');
    });

    it('rejects a callback whose state does not match the cookie', async () => {
      const start = await request(app).get('/api/auth/google');
      const state = getCookie(start.headers['set-cookie'], 'oauth_state');
      expect(state).toBeDefined();

      const res = await request(app)
        .get('/api/auth/google/callback')
        .query({ code: 'code-1', state: 'tampered-state' })
        .set('Cookie', [`oauth_state=${state}`]);

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(
        'http://localhost:5173/login?error=state'
      );
    });

    it('rejects a callback without a state cookie', async () => {
      const res = await request(app)
        .get('/api/auth/google/callback')
        .query({ code: 'code-1', state: 'some-state' });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(
        'http://localhost:5173/login?error=state'
      );
    });

    it('reports missing_code when state is valid but the code is absent', async () => {
      const start = await request(app).get('/api/auth/google');
      const state = getCookie(start.headers['set-cookie'], 'oauth_state');

      const res = await request(app)
        .get('/api/auth/google/callback')
        .query({ state })
        .set('Cookie', [`oauth_state=${state}`]);

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(
        'http://localhost:5173/login?error=missing_code'
      );
    });

    it('maps a Google error query to oauth_failed', async () => {
      const start = await request(app).get('/api/auth/google');
      const state = getCookie(start.headers['set-cookie'], 'oauth_state');

      const res = await request(app)
        .get('/api/auth/google/callback')
        .query({ error: 'access_denied', state })
        .set('Cookie', [`oauth_state=${state}`]);

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(
        'http://localhost:5173/login?error=oauth_failed'
      );
    });
  });
});
