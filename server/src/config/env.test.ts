import { describe, expect, it } from 'vitest';
import {
  getClientUrl,
  isMockMode,
  parseEnv,
  validateEnv,
} from './env.js';

describe('environment config', () => {
  it('applies safe defaults', () => {
    const env = parseEnv({});

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3001);
    expect(env.OPENAI_MODEL).toBe('gpt-4o-mini');
    expect(env.CLIENT_URL).toBe('http://localhost:5173');
  });

  it('rejects a non-numeric PORT with a clear message', () => {
    expect(() => parseEnv({ PORT: 'not-a-port' })).toThrow(
      /Invalid environment variables/
    );
  });

  it('requires DATABASE_URL and JWT_SECRET outside tests', () => {
    expect(() => validateEnv({ NODE_ENV: 'development' })).toThrow(
      /DATABASE_URL is required/
    );
    expect(() => validateEnv({ NODE_ENV: 'development' })).toThrow(
      /JWT_SECRET is required/
    );
  });

  it('requires provider keys in real mode', () => {
    const source = {
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://localhost/test',
      JWT_SECRET: 'a-very-long-test-secret-value',
    };

    expect(() => validateEnv(source)).toThrow(/GOOGLE_CLIENT_ID/);
    expect(() => validateEnv(source)).toThrow(/OPENAI_API_KEY/);
  });

  it('treats placeholder provider keys as missing in real mode', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        DATABASE_URL: 'postgresql://localhost/test',
        JWT_SECRET: 'a-very-long-test-secret-value',
        GOOGLE_CLIENT_ID: 'your-google-client-id',
        GOOGLE_CLIENT_SECRET: 'your-google-client-secret',
        OPENAI_API_KEY: 'sk-your-openai-api-key',
      })
    ).toThrow(/GOOGLE_CLIENT_ID/);
  });

  it('boots without provider keys in mock mode', () => {
    const env = validateEnv({
      NODE_ENV: 'development',
      MOCK_EXTERNALS: 'true',
      DATABASE_URL: 'postgresql://localhost/test',
      JWT_SECRET: 'a-very-long-test-secret-value',
    });

    expect(env.MOCK_EXTERNALS).toBe('true');
  });

  it('skips required values in the test environment', () => {
    expect(() => validateEnv({ NODE_ENV: 'test' })).not.toThrow();
  });

  it('never treats mock mode as active in production', () => {
    expect(
      isMockMode({ NODE_ENV: 'production', MOCK_EXTERNALS: 'true' })
    ).toBe(false);
    expect(
      isMockMode({ NODE_ENV: 'development', MOCK_EXTERNALS: 'true' })
    ).toBe(true);
  });

  it('falls back to the default client URL', () => {
    expect(getClientUrl({})).toBe('http://localhost:5173');
    expect(
      getClientUrl({ CLIENT_URL: 'https://example.com' })
    ).toBe('https://example.com');
  });
});
