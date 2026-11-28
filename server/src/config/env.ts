import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().trim().min(1).optional(),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .optional(),
  GOOGLE_CLIENT_ID: z.string().trim().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(1).optional(),
  GOOGLE_CALLBACK_URL: z
    .string()
    .url()
    .default('http://localhost:3001/api/auth/google/callback'),
  OPENAI_API_KEY: z.string().trim().min(1).optional(),
  OPENAI_MODEL: z.string().trim().min(1).default('gpt-4o-mini'),
  AI_PROVIDER: z.enum(['mock', 'openai', 'opencode-go', 'gemini']).optional(),
  OPENCODE_API_KEY: z.string().trim().min(1).optional(),
  OPENCODE_GO_BASE_URL: z
    .string()
    .url()
    .default('https://opencode.ai/zen/go/v1'),
  OPENCODE_GO_MODEL: z.string().trim().min(1).default('deepseek-v4.1-flash'),
  GEMINI_API_KEY: z.string().trim().min(1).optional(),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-2.5-flash'),
  LEMONSQUEEZY_API_KEY: z.string().trim().min(1).optional(),
  LEMONSQUEEZY_STORE_ID: z.string().trim().min(1).optional(),
  LEMONSQUEEZY_PRO_VARIANT_ID: z.string().trim().min(1).optional(),
  LEMONSQUEEZY_WEBHOOK_SECRET: z.string().trim().min(1).optional(),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  MOCK_EXTERNALS: z.enum(['true', 'false']).optional(),
  JSON_BODY_LIMIT: z.string().trim().min(1).default('1mb'),
});

export type Env = z.infer<typeof envSchema>;

const DEFAULT_CLIENT_URL = 'http://localhost:5173';

function hasRealValue(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && !trimmed.startsWith('your-') && !trimmed.startsWith('sk-your-');
}

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('\n');
}

/**
 * Parses environment variables without applying runtime requirements.
 * The full startup check lives in `validateEnv`.
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    throw new Error(
      `Invalid environment variables:\n${formatIssues(parsed.error)}\n` +
        'Check server/.env against server/.env.example.'
    );
  }

  return parsed.data;
}

/**
 * Validates configuration needed to boot. Missing optional provider keys are
 * tolerated in mock mode and tests, but never in a real (non-mock) run.
 */
export function validateEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const env = parseEnv(source);
  const isTest = env.NODE_ENV === 'test';
  const mock = env.NODE_ENV !== 'production' && env.MOCK_EXTERNALS === 'true';
  const problems: string[] = [];

  if (!isTest) {
    if (!env.JWT_SECRET) {
      problems.push('JWT_SECRET is required (at least 16 characters).');
    }
    if (!env.DATABASE_URL) {
      problems.push(
        'DATABASE_URL is required (PostgreSQL connection string).'
      );
    }
  }

  if (!isTest && !mock) {
    if (!hasRealValue(env.GOOGLE_CLIENT_ID)) {
      problems.push('GOOGLE_CLIENT_ID is required unless MOCK_EXTERNALS=true.');
    }
    if (!hasRealValue(env.GOOGLE_CLIENT_SECRET)) {
      problems.push(
        'GOOGLE_CLIENT_SECRET is required unless MOCK_EXTERNALS=true.'
      );
    }
    if (
      !hasRealValue(env.OPENAI_API_KEY) &&
      !hasRealValue(env.OPENCODE_API_KEY) &&
      !hasRealValue(env.GEMINI_API_KEY)
    ) {
      problems.push(
        'OPENAI_API_KEY, OPENCODE_API_KEY, or GEMINI_API_KEY is required unless MOCK_EXTERNALS=true.'
      );
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n${problems
        .map((problem) => `  - ${problem}`)
        .join('\n')}\n` +
        'See server/.env.example for the full list of variables.'
    );
  }

  return env;
}

export function isMockMode(
  source: NodeJS.ProcessEnv = process.env
): boolean {
  return (
    source.NODE_ENV !== 'production' && source.MOCK_EXTERNALS === 'true'
  );
}

export function isProduction(
  source: NodeJS.ProcessEnv = process.env
): boolean {
  return source.NODE_ENV === 'production';
}

export function getClientUrl(
  source: NodeJS.ProcessEnv = process.env
): string {
  return source.CLIENT_URL || DEFAULT_CLIENT_URL;
}

export function getJsonBodyLimit(
  source: NodeJS.ProcessEnv = process.env
): string {
  return source.JSON_BODY_LIMIT || '1mb';
}
