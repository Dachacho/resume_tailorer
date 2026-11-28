import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { users } from '../db/schema.js';
import { getClientUrl, isMockMode } from '../config/env.js';
import { asyncHandler } from '../lib/async-handler.js';
import { setAuthCookie, clearAuthCookie } from '../lib/cookies.js';
import { AppError } from '../lib/errors.js';
import { signToken } from '../lib/jwt.js';
import {
  clearOAuthStateCookie,
  createOAuthState,
  OAUTH_STATE_COOKIE,
  setOAuthStateCookie,
  verifyOAuthState,
} from '../lib/oauth-state.js';
import { toPublicUser } from '../lib/user.js';
import { syncMonthlyUsage } from '../lib/usage.js';
import { auth, type AuthRequest } from '../middleware/auth.js';
import {
  exchangeCodeForUser,
  getGoogleAuthUrl,
  isGoogleConfigured,
} from '../services/google.js';

const router = Router();

const DEV_DEFAULT_EMAIL = 'demo@resumetailorer.local';
const DEV_DEFAULT_NAME = 'Demo User';

const devLoginSchema = z.object({
  email: z.string().trim().email().optional(),
});

router.get('/google', (req, res) => {
  if (!isGoogleConfigured()) {
    throw new AppError(
      400,
      'Google OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.'
    );
  }

  const state = createOAuthState();
  setOAuthStateCookie(res, state);
  res.redirect(getGoogleAuthUrl(state));
});

router.get(
  '/google/callback',
  asyncHandler(async (req, res) => {
    const clientUrl = getClientUrl();
    const cookieState = req.cookies?.[OAUTH_STATE_COOKIE] as
      | string
      | undefined;
    const queryState =
      typeof req.query.state === 'string' ? req.query.state : undefined;

    clearOAuthStateCookie(res);

    if (typeof req.query.error === 'string') {
      return res.redirect(`${clientUrl}/login?error=oauth_failed`);
    }

    if (
      !cookieState ||
      !queryState ||
      cookieState !== queryState ||
      !verifyOAuthState(cookieState)
    ) {
      return res.redirect(`${clientUrl}/login?error=state`);
    }

    const code =
      typeof req.query.code === 'string' ? req.query.code : undefined;

    if (!code) {
      return res.redirect(`${clientUrl}/login?error=missing_code`);
    }

    try {
      const profile = await exchangeCodeForUser(code);
      const db = getDb();

      const googleRows = await db
        .select()
        .from(users)
        .where(eq(users.googleId, profile.googleId))
        .limit(1);

      let user = googleRows[0];

      if (!user) {
        const emailRows = await db
          .select()
          .from(users)
          .where(eq(users.email, profile.email))
          .limit(1);

        const existingByEmail = emailRows[0];

        if (existingByEmail) {
          const updatedRows = await db
            .update(users)
            .set({
              googleId: profile.googleId,
              name: profile.name ?? existingByEmail.name,
              avatarUrl: profile.avatarUrl ?? existingByEmail.avatarUrl,
            })
            .where(eq(users.id, existingByEmail.id))
            .returning();
          user = updatedRows[0];
        } else {
          const insertedRows = await db
            .insert(users)
            .values({
              googleId: profile.googleId,
              email: profile.email,
              name: profile.name,
              avatarUrl: profile.avatarUrl,
              plan: 'free',
              tailorsUsedThisMonth: 0,
            })
            .returning();
          user = insertedRows[0];
        }
      }

      if (!user) {
        throw new Error('Failed to persist the Google user');
      }

      setAuthCookie(res, signToken(user.id));
      return res.redirect(`${clientUrl}/auth/callback`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown error';
      console.error('OAuth callback failed:', reason);
      return res.redirect(`${clientUrl}/login?error=oauth_failed`);
    }
  })
);

router.post(
  '/dev',
  asyncHandler(async (req, res) => {
    if (!isMockMode()) {
      throw new AppError(404, 'Not found');
    }

    const parsed = devLoginSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      throw new AppError(400, 'Invalid email address.');
    }

    const email = parsed.data.email ?? DEV_DEFAULT_EMAIL;
    const db = getDb();

    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    let user = existingRows[0];

    if (!user) {
      const insertedRows = await db
        .insert(users)
        .values({
          googleId: `dev:${email}`,
          email,
          name: DEV_DEFAULT_NAME,
          avatarUrl: null,
          plan: 'free',
          tailorsUsedThisMonth: 0,
        })
        .returning();
      user = insertedRows[0];
    }

    if (!user) {
      throw new Error('Failed to create the demo user');
    }

    setAuthCookie(res, signToken(user.id));
    res.json({ user: toPublicUser(user) });
  })
);

router.get(
  '/me',
  auth,
  asyncHandler(async (req, res) => {
    const { userId } = req as AuthRequest;
    const db = getDb();

    const rows = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const user = rows[0];

    if (!user) {
      throw new AppError(404, 'User not found');
    }

    const usedThisMonth = await syncMonthlyUsage(user);
    res.json({ user: toPublicUser(user, usedThisMonth) });
  })
);

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

export { router as authRouter };
