import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseGeminiOutput, parseModelOutput, tailorResume } from './openai.js';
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
    vi.stubEnv('AI_PROVIDER', 'openai');
    createMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('parseModelOutput', () => {
    it('accepts a valid response', () => {
      const result = parseModelOutput(JSON.stringify(validOutput));

      expect(result).toEqual(validOutput);
    });


    it('parses the Gemini plain-text format', () => {
      const content = [
        'SCORE_BEFORE: 51',
        'SCORE_AFTER: 84',
        'SUGGESTIONS:',
        '- Lead with the PostgreSQL work.',
        '- Mirror the posting keywords.',
        'LATEX:',
        validLatex,
        'END_LATEX',
      ].join('\n');

      const result = parseGeminiOutput(content, validLatex);

      expect(result.scoreBefore).toBe(51);
      expect(result.scoreAfter).toBe(84);
      expect(result.tailoredLatex).toBe(validLatex);
      expect(result.suggestions).toHaveLength(2);
    });


    it('keeps the original preamble exactly', () => {
      const source = [
        '\\documentclass{article}',
        '\\usepackage[dvipsnames]{color}',
        '\\begin{document}',
        'Old body',
        '\\end{document}',
      ].join('\n');
      const changedPreamble = [
        '\\documentclass{article}',
        '\\usepackage[dvipsNames]{color}',
        '\\begin{document}',
        'New body',
        '\\end{document}',
      ].join('\n');

      const result = parseModelOutput(
        JSON.stringify({ ...validOutput, tailoredLatex: changedPreamble }),
        source
      );

      expect(result.tailoredLatex).toContain(
        '\\usepackage[dvipsnames]{color}'
      );
      expect(result.tailoredLatex).not.toContain('dvipsNames');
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


    it('rejects output that deleted resume bullets', () => {
      const source = [
        '\\documentclass{article}',
        '\\begin{document}',
        '\\resumeItem{First bullet}',
        '\\resumeItem{Second bullet}',
        '\\end{document}',
      ].join('\n');
      const missingBullet = [
        '\\documentclass{article}',
        '\\begin{document}',
        '\\resumeItem{First bullet}',
        '\\end{document}',
      ].join('\n');

      expect(() =>
        parseModelOutput(
          JSON.stringify({ ...validOutput, tailoredLatex: missingBullet }),
          source
        )
      ).toThrow(/removed content/);
    });


    it('rejects LaTeX with unbalanced braces', () => {
      const broken = [
        '\\documentclass{article}',
        '\\begin{document}',
        '\\begin{itemize}[label={}]}',
        '\\end{document}',
      ].join('\n');

      expect(() =>
        parseModelOutput(
          JSON.stringify({ ...validOutput, tailoredLatex: broken })
        )
      ).toThrow(/invalid LaTeX/);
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
      vi.stubEnv('AI_PROVIDER', 'mock');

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


    it('routes to OpenCode Go, sends the session header, and parses the result', async () => {
      vi.stubEnv('AI_PROVIDER', 'opencode-go');
      vi.stubEnv('OPENCODE_API_KEY', 'st_test_token');
      vi.stubEnv('OPENCODE_GO_BASE_URL', 'https://example.test/zen/go/v1');
      vi.stubEnv('OPENCODE_GO_MODEL', 'deepseek-v4.1-flash');

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify(validOutput) } }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const result = await tailorResume(input);

      expect(result).toEqual(validOutput);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [
        string,
        { headers: Record<string, string>; body: string },
      ];
      expect(url).toBe('https://example.test/zen/go/v1/chat/completions');
      expect(init.headers.Authorization).toBe('Bearer st_test_token');
      expect(init.headers['x-opencode-session']).toMatch(
        /^[0-9a-f-]{36}$/
      );
      const body = JSON.parse(init.body) as {
        model: string;
        response_format: { type: string };
      };
      expect(body.model).toBe('deepseek-v4.1-flash');
      expect(body.response_format).toEqual({ type: 'json_object' });
    });


    it('routes to Gemini with the Google AI Studio key', async () => {
      vi.stubEnv('AI_PROVIDER', 'gemini');
      vi.stubEnv('GEMINI_API_KEY', 'AIza_test_key');
      vi.stubEnv('GEMINI_BASE_URL', 'https://example.test/v1beta/openai');
      vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-flash');

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify(validOutput) } }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const result = await tailorResume(input);

      expect(result).toEqual(validOutput);
      const [url, init] = fetchMock.mock.calls[0] as [
        string,
        { headers: Record<string, string>; body: string },
      ];
      expect(url).toBe('https://example.test/v1beta/openai/chat/completions');
      expect(init.headers.Authorization).toBe('Bearer AIza_test_key');
      const body = JSON.parse(init.body) as { model: string };
      expect(body.model).toBe('gemini-2.5-flash');
    });

    it('wraps OpenCode Go failures in a 502', async () => {
      vi.stubEnv('AI_PROVIDER', 'opencode-go');
      vi.stubEnv('OPENCODE_API_KEY', 'st_test_token');
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          status: 429,
          text: async () => 'rate limited',
        })
      );

      await expect(tailorResume(input)).rejects.toMatchObject({
        status: 502,
      });
    });

    it('fails clearly when OpenCode Go has no credential', async () => {
      vi.stubEnv('AI_PROVIDER', 'opencode-go');
      vi.stubEnv('OPENCODE_GO_AUTO_AUTH', 'false');

      await expect(tailorResume(input)).rejects.toMatchObject({
        status: 502,
        message: expect.stringContaining('OpenCode Go is not configured'),
      });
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
