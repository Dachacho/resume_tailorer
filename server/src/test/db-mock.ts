import { vi } from 'vitest';

interface SelectChain {
  from: (table?: unknown) => SelectChain;
  where: (condition?: unknown) => SelectChain;
  orderBy: (value?: unknown) => SelectChain;
  limit: (value: number) => Promise<unknown[]>;
  then: (
    onFulfilled: (value: unknown[]) => unknown,
    onRejected?: (reason: unknown) => unknown
  ) => Promise<unknown>;
}

interface InsertChain {
  values: (values: unknown) => InsertChain;
  returning: () => Promise<unknown[]>;
  then: (
    onFulfilled: (value: unknown[]) => unknown,
    onRejected?: (reason: unknown) => unknown
  ) => Promise<unknown>;
}

interface UpdateChain {
  set: (values: unknown) => UpdateChain;
  where: (condition?: unknown) => UpdateChain;
  returning: () => Promise<unknown[]>;
  then: (
    onFulfilled: (value: unknown[]) => unknown,
    onRejected?: (reason: unknown) => unknown
  ) => Promise<unknown>;
}

/**
 * Minimal chainable Drizzle mock. Each operation consumes the next queued
 * result array, which keeps tests explicit about query order.
 *
 * Supports the chains used in this codebase:
 *   select().from().where().orderBy().limit()
 *   insert().values().returning()
 *   update().set().where().returning()
 *   await update().set().where()
 */
export function createDbMock() {
  const selectResults: unknown[][] = [];
  const insertResults: unknown[][] = [];
  const updateResults: unknown[][] = [];

  const insertValuesCalls: unknown[] = [];
  const updateSetCalls: unknown[] = [];
  const selectLimitCalls: number[] = [];
  let orderByCallCount = 0;

  const select = vi.fn((_fields?: unknown) => {
    const chain: SelectChain = {
      from: vi.fn(() => chain),
      where: vi.fn(() => chain),
      orderBy: vi.fn(() => {
        orderByCallCount += 1;
        return chain;
      }),
      limit: vi.fn((value: number) => {
        selectLimitCalls.push(value);
        return Promise.resolve(selectResults.shift() ?? []);
      }),
      then: (
        onFulfilled: (value: unknown[]) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) =>
        Promise.resolve(selectResults.shift() ?? []).then(
          onFulfilled,
          onRejected
        ),
    };

    return chain;
  });

  const insert = vi.fn((_table?: unknown) => {
    const chain: InsertChain = {
      values: vi.fn((values: unknown) => {
        insertValuesCalls.push(values);
        return chain;
      }),
      returning: vi.fn(() =>
        Promise.resolve(insertResults.shift() ?? [])
      ),
      then: (
        onFulfilled: (value: unknown[]) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) =>
        Promise.resolve(insertResults.shift() ?? []).then(
          onFulfilled,
          onRejected
        ),
    };

    return chain;
  });

  const update = vi.fn((_table?: unknown) => {
    const chain: UpdateChain = {
      set: vi.fn((values: unknown) => {
        updateSetCalls.push(values);
        return chain;
      }),
      where: vi.fn(() => chain),
      returning: vi.fn(() =>
        Promise.resolve(updateResults.shift() ?? [])
      ),
      then: (
        onFulfilled: (value: unknown[]) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) =>
        Promise.resolve(updateResults.shift() ?? []).then(
          onFulfilled,
          onRejected
        ),
    };

    return chain;
  });

  return {
    db: { select, insert, update },
    queueSelect: (...rows: unknown[][]) => selectResults.push(...rows),
    queueInsert: (...rows: unknown[][]) => insertResults.push(...rows),
    queueUpdate: (...rows: unknown[][]) => updateResults.push(...rows),
    insertValuesCalls,
    updateSetCalls,
    selectLimitCalls,
    getOrderByCallCount: () => orderByCallCount,
    select,
    insert,
    update,
  };
}

export type DbMock = ReturnType<typeof createDbMock>;

export function createUserRow(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    id: 'user-1',
    googleId: 'google-1',
    email: 'user@example.com',
    name: 'Test User',
    avatarUrl: null,
    plan: 'free',
    tailorsUsedThisMonth: 0,
    tailorResetDate: new Date('2999-01-01T00:00:00.000Z'),
    lemonSqueezyCustomerId: null,
    lemonSqueezySubscriptionId: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

export function createResumeRow(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    id: 'resume-1',
    userId: 'user-1',
    originalFilename: 'resume.pdf',
    jobDescription: 'A job description for a senior engineer role.',
    scoreBefore: 58,
    scoreAfter: 87,
    sourceLatex:
      '\\documentclass{article}\\begin{document}Jane Doe\\end{document}',
    tailoredLatex:
      '\\documentclass{article}\\begin{document}Tailored Jane Doe\\end{document}',
    suggestions: ['Reorder experience', 'Add metrics'],
    createdAt: new Date('2026-05-01T12:00:00.000Z'),
    ...overrides,
  };
}
