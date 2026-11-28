import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import { getJwtSecret } from './jwt.js';

export const OAUTH_STATE_COOKIE = 'oauth_state';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function stateCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}

function signNonce(nonce: string): string {
  return createHmac('sha256', getJwtSecret()).update(nonce).digest('hex');
}

/**
 * Creates a random nonce signed with an HMAC so a tampered state cookie is
 * rejected even if the attacker can write cookies.
 */
export function createOAuthState(): string {
  const nonce = randomBytes(24).toString('hex');
  return `${nonce}.${signNonce(nonce)}`;
}

export function verifyOAuthState(value: string): boolean {
  const separator = value.lastIndexOf('.');
  if (separator <= 0) return false;

  const nonce = value.slice(0, separator);
  const provided = value.slice(separator + 1);
  const expected = signNonce(nonce);
  const providedBuffer = Buffer.from(provided, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');

  if (providedBuffer.length !== expectedBuffer.length) return false;

  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export function setOAuthStateCookie(res: Response, state: string): void {
  res.cookie(OAUTH_STATE_COOKIE, state, {
    ...stateCookieOptions(),
    maxAge: OAUTH_STATE_TTL_MS,
  });
}

export function clearOAuthStateCookie(res: Response): void {
  res.clearCookie(OAUTH_STATE_COOKIE, stateCookieOptions());
}
