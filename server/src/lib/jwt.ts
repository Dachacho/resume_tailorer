import jwt, { type SignOptions } from 'jsonwebtoken';

const EXPIRES_IN: SignOptions['expiresIn'] = '7d';
const TEST_SECRET = 'test-jwt-secret-for-testing-only-32chars';

export interface TokenPayload {
  userId: string;
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === 'test') return TEST_SECRET;

  throw new Error(
    'JWT_SECRET is not configured. Set it in server/.env before starting the server.'
  );
}

export function signToken(
  userId: string,
  expiresIn: SignOptions['expiresIn'] = EXPIRES_IN
): string {
  return jwt.sign({ userId }, getJwtSecret(), { expiresIn });
}

export function verifyToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, getJwtSecret());

  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof (decoded as Record<string, unknown>).userId !== 'string'
  ) {
    throw new Error('Invalid token payload');
  }

  return { userId: (decoded as Record<string, unknown>).userId as string };
}
