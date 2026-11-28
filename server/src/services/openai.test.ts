import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseModelOutput, tailorResume } from './openai.js';
import { AiProviderError } from '../lib/errors.js';

const { createMock } = vi.hoisted(() => ({ createMock: vi.fn() }));

vi.mock('openai', () => ({
  default: class MockOpenAI {
    chat = { completions: { create: createMock } };
  },
}));

const validLatex = [
  '\\documentclass{article}',
  '\\begin{document}',
  'Tailored resume content.',
  '\\end{document}',
].join('\n');

const validOutput = {
  scoreBefore: 61,
  scoreAfter: 92,
  tailoredLatex: validLatex,
  suggestions: ['Lead with impact', 'Mirror keywords'],
};

const input = {
  latexSource: validLatex,
  jobDescription: 'We need a backend engineer with PostgreSQL skills.',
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

      expect(result).toEqual(validOutput);
    });

    it('strips a JSON code fence from the model response', () => {
      const fenced = '```json\n' + JSON.stringify(validOutput) + '\n```';
      const result = parseModelOutput(fenced);

      expect(result.scoreAfter).toBe(92);
    });

    it('strips a LaTeX code fence inside the JSON value', () => {
      const result = parseModelOutput(
        JSON.stringify({
          ...validOutput,
          tailoredLatex: '```latex\n' + validLatex + '\n```',
        })
      );

      expect(result.tailoredLatex).toBe(validLatex);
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
        parseModelOutput(JSON.stringify({ scoreBefore: 10, scoreAfter: 20 }))
      ).toThrow(AiProviderError);
    });

    it('rejects a response with no usable suggestions', () => {
      expect(() =>
        parseModelOutput(
          JSON.stringify({ ...validOutput, suggestions: [] })
        )
      ).toThrow(AiProviderError);
    });

    it('rejects empty LaTeX', () => {
      expect(() =>
        parseModelOutput(
          JSON.stringify({ ...validOutput, tailoredLatex: '   ' })
        )
      ).toThrow(AiProviderError);
    });

    it('rejects output that is not a complete LaTeX document', () => {
      expect(() =>
        parseModelOutput(
          JSON.stringify({
            ...validOutput,
            tailoredLatex: '\\documentclass{article}\nNo body.',
          })
        )
      ).toThrow(/invalid LaTeX/);
    });
  });

  describe('tailorResume', () => {
    it('returns deterministic mock LaTeX without calling OpenAI', async () => {
      vi.stubEnv('MOCK_EXTERNALS', 'true');

      const mockSource = [
        '\\documentclass{article}',
        '\\begin{document}',
        '\\resumeItemListStart',
        '\\resumeItem{Managed social media calendars.}',
        '\\resumeItem{Built PostgreSQL REST APIs in Node.js.}',
        '\\resumeItemListEnd',
        '\\end{document}',
      ].join('\n');

      const result = await tailorResume({
        latexSource: mockSource,
        jobDescription:
          'Backend engineer with PostgreSQL, Node.js, and REST API experience.',
      });

      expect(result.scoreBefore).toBe(58);
      expect(result.scoreAfter).toBe(87);
      expect(result.tailoredLatex).toContain('\\documentclass');
      expect(result.tailoredLatex).toContain('reordered 2 resume lines');
      expect(result.tailoredLatex.indexOf('PostgreSQL REST APIs')).toBeLessThan(
        result.tailoredLatex.indexOf('Managed social media')
      );
      expect(result.tailoredLatex).not.toContain(
        'Tailored draft (demo mode)'
      );
      expect(result.suggestions.length).toBeGreaterThan(0);
      expect(createMock).not.toHaveBeenCalled();
    });

    it('calls OpenAI and returns validated output', async () => {
      createMock.mockResolvedValue({
        choices: [{ message: { content: JSON.stringify(validOutput) } }],
      });

      const result = await tailorResume(input);

      expect(result.scoreBefore).toBe(61);
      expect(createMock).toHaveBeenCalledTimes(1);
      const request = createMock.mock.calls[0]?.[0] as Record<
        string,
        unknown
      >;
      expect(request.model).toBe('test-model');
      expect(request.response_format).toEqual({ type: 'json_object' });
      expect(JSON.stringify(request.messages)).toContain('LATEX RESUME');
    });

    it('wraps provider failures in a 502 AiProviderError', async () => {
      createMock.mockRejectedValue(new Error('rate limited'));

      await expect(tailorResume(input)).rejects.toMatchObject({ status: 502 });
    });

    it('rejects an empty model response', async () => {
      createMock.mockResolvedValue({
        choices: [{ message: { content: null } }],
      });

      await expect(tailorResume(input)).rejects.toBeInstanceOf(
        AiProviderError
      );
    });

    it('fails clearly when the API key is missing outside mock mode', async () => {
      vi.stubEnv('OPENAI_API_KEY', '');

      await expect(tailorResume(input)).rejects.toMatchObject({
        status: 502,
        message: expect.stringContaining('not configured'),
      });
    });
  });
});
