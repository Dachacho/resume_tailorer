import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseModelOutput, tailorResume } from './openai.js';
import { AiProviderError } from '../lib/errors.js';

const { createMock } = vi.hoisted(() => ({ createMock: vi.fn() }));

vi.mock('openai', () => ({
  default: class MockOpenAI {
    chat = { completions: { create: createMock } };
  },
}));

const validOutput = {
  scoreBefore: 61,
  scoreAfter: 92,
  tailoredResume: '# Tailored Resume\n\nExperience',
  suggestions: ['Lead with impact', 'Mirror keywords'],
};

describe('openai service', () => {
  beforeEach(() => {
    vi.stubEnv('MOCK_EXTERNALS', 'false');
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    vi.stubEnv('OPENAI_MODEL', 'test-model');
    createMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('parseModelOutput', () => {
    it('accepts a valid response', () => {
      const result = parseModelOutput(JSON.stringify(validOutput));

      expect(result).toEqual({
        scoreBefore: 61,
        scoreAfter: 92,
        tailoredResume: '# Tailored Resume\n\nExperience',
        suggestions: ['Lead with impact', 'Mirror keywords'],
      });
    });

    it('strips a JSON code fence from the model response', () => {
      const fenced = '```json\n' + JSON.stringify(validOutput) + '\n```';
      const result = parseModelOutput(fenced);

      expect(result.scoreAfter).toBe(92);
    });

    it('clamps and rounds out-of-range scores', () => {
      const result = parseModelOutput(
        JSON.stringify({
          ...validOutput,
          scoreBefore: -20,
          scoreAfter: 140.6,
        })
      );

      expect(result.scoreBefore).toBe(0);
      expect(result.scoreAfter).toBe(100);
    });

    it('trims suggestions and removes empty ones', () => {
      const result = parseModelOutput(
        JSON.stringify({
          ...validOutput,
          suggestions: ['  Keep this  ', '   ', ''],
        })
      );

      expect(result.suggestions).toEqual(['Keep this']);
    });

    it('rejects invalid JSON', () => {
      expect(() => parseModelOutput('not json')).toThrow(AiProviderError);
    });

    it('rejects a response with missing fields', () => {
      expect(() =>
        parseModelOutput(
          JSON.stringify({ scoreBefore: 10, scoreAfter: 20 })
        )
      ).toThrow(AiProviderError);
    });

    it('rejects a response with no usable suggestions', () => {
      expect(() =>
        parseModelOutput(
          JSON.stringify({ ...validOutput, suggestions: [] })
        )
      ).toThrow(AiProviderError);
    });

    it('rejects an empty tailored resume', () => {
      expect(() =>
        parseModelOutput(
          JSON.stringify({ ...validOutput, tailoredResume: '   ' })
        )
      ).toThrow(AiProviderError);
    });
  });

  describe('tailorResume', () => {
    it('returns deterministic mock output without calling OpenAI', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');

      const result = await tailorResume({
        resumeText: 'Jane Doe\nSoftware Engineer\nBuilt APIs.',
        jobDescription: 'We need a backend engineer with PostgreSQL skills.',
      });

      expect(result.scoreBefore).toBe(58);
      expect(result.scoreAfter).toBe(87);
      expect(result.tailoredResume).toContain('Tailored Resume');
      expect(result.suggestions.length).toBeGreaterThan(0);
      expect(createMock).not.toHaveBeenCalled();
    });

    it('calls OpenAI and returns validated output', async () => {
      createMock.mockResolvedValue({
        choices: [
          { message: { content: JSON.stringify(validOutput) } },
        ],
      });

      const result = await tailorResume({
        resumeText: 'Jane Doe\nSoftware Engineer',
        jobDescription: 'We need a backend engineer.',
      });

      expect(result.scoreBefore).toBe(61);
      expect(createMock).toHaveBeenCalledTimes(1);
      const request = createMock.mock.calls[0]?.[0] as Record<
        string,
        unknown
      >;
      expect(request.model).toBe('test-model');
      expect(request.response_format).toEqual({ type: 'json_object' });
    });

    it('wraps provider failures in a 502 AiProviderError', async () => {
      createMock.mockRejectedValue(new Error('rate limited'));

      await expect(
        tailorResume({
          resumeText: 'Jane Doe\nSoftware Engineer',
          jobDescription: 'We need a backend engineer.',
        })
      ).rejects.toMatchObject({ status: 502 });
    });

    it('rejects an empty model response', async () => {
      createMock.mockResolvedValue({
        choices: [{ message: { content: null } }],
      });

      await expect(
        tailorResume({
          resumeText: 'Jane Doe\nSoftware Engineer',
          jobDescription: 'We need a backend engineer.',
        })
      ).rejects.toBeInstanceOf(AiProviderError);
    });

    it('fails clearly when the API key is missing outside mock mode', async () => {
      vi.stubEnv('OPENAI_API_KEY', '');

      await expect(
        tailorResume({
          resumeText: 'Jane Doe\nSoftware Engineer',
          jobDescription: 'We need a backend engineer.',
        })
      ).rejects.toMatchObject({
        status: 502,
        message: expect.stringContaining('not configured'),
      });
    });
  });
});
