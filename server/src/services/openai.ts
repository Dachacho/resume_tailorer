import OpenAI from 'openai';
import { z } from 'zod';
import { isMockMode } from '../config/env.js';
import { AiProviderError } from '../lib/errors.js';

export interface TailorInput {
  latexSource: string;
  jobDescription: string;
}

export interface TailorOutput {
  scoreBefore: number;
  scoreAfter: number;
  tailoredLatex: string;
  suggestions: string[];
}

const DEFAULT_MODEL = 'gpt-4o-mini';
const MAX_SUGGESTIONS = 8;

const modelOutputSchema = z.object({
  scoreBefore: z.number(),
  scoreAfter: z.number(),
  tailoredLatex: z.string(),
  suggestions: z.array(z.string()),
});

const INVALID_RESPONSE_MESSAGE =
  'The AI service returned an invalid response. Please try again.';

const INVALID_LATEX_MESSAGE =
  'The AI service returned invalid LaTeX. Your original file was not changed. Please try again.';

const SYSTEM_PROMPT = `You are an expert LaTeX resume editor who tailors resumes to a specific job description.

Rules:
- Return the FULL, complete, compilable LaTeX document, including the preamble and \\documentclass.
- Preserve the preamble, packages, custom commands, macros, fonts, and layout commands unless a change is strictly required to compile.
- Only change resume content: reorder sections and bullets so the most relevant experience leads, reword for clarity and impact, and mirror keywords from the job description where the candidate's real experience supports them.
- Never invent employers, job titles, dates, degrees, certifications, metrics, skills, or experience that are not in the original document.
- Keep it truthful, ATS-friendly, and valid LaTeX. Escape special characters correctly.
- Do not wrap the LaTeX in Markdown fences and do not add commentary outside the JSON response.
- Score honestly: scoreBefore is how well the original resume matches the job, scoreAfter is the tailored version's match. Both are integers from 0 to 100.

Return ONLY a JSON object with this exact shape:
{
  "scoreBefore": 0-100 integer,
  "scoreAfter": 0-100 integer,
  "tailoredLatex": "full compilable LaTeX document as a JSON string",
  "suggestions": ["short actionable suggestion", "..."]
}`;

function stripJsonFence(content: string): string {
  const trimmed = content.trim();
  if (!trimmed.startsWith('```')) return trimmed;

  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

function stripLatexFence(content: string): string {
  const trimmed = content.trim();
  if (!trimmed.startsWith('```')) return trimmed;

  return trimmed
    .replace(/^```(?:latex|tex)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  return Math.min(100, Math.max(0, Math.round(value)));
}

export function isValidLatexDocument(value: string): boolean {
  return (
    value.includes('\\documentclass') &&
    value.includes('\\begin{document}') &&
    value.includes('\\end{document}') &&
    !value.includes('\u0000')
  );
}

/**
 * Validates and normalizes untrusted model output. Exported so parsing rules
 * can be tested without a network call.
 */
export function parseModelOutput(content: string): TailorOutput {
  let json: unknown;

  try {
    json = JSON.parse(stripJsonFence(content));
  } catch {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  const parsed = modelOutputSchema.safeParse(json);

  if (!parsed.success) {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  const tailoredLatex = stripLatexFence(parsed.data.tailoredLatex);

  const suggestions = parsed.data.suggestions
    .map((suggestion) => suggestion.trim())
    .filter((suggestion) => suggestion.length > 0)
    .slice(0, MAX_SUGGESTIONS);

  if (tailoredLatex.length === 0 || suggestions.length === 0) {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  if (!isValidLatexDocument(tailoredLatex)) {
    throw new AiProviderError(INVALID_LATEX_MESSAGE);
  }

  return {
    scoreBefore: clampScore(parsed.data.scoreBefore),
    scoreAfter: clampScore(parsed.data.scoreAfter),
    tailoredLatex,
    suggestions,
  };
}

const MOCK_SUGGESTIONS = [
  'Move the most relevant recent role to the top of the experience section.',
  'Add measurable outcomes to bullets where you already have the numbers.',
  "Mirror the job description's key terms in your summary and skills list.",
];

function insertBeforeDocumentEnd(source: string, insert: string): string {
  const endIndex = source.lastIndexOf('\\end{document}');
  if (endIndex === -1) return source;
  return source.slice(0, endIndex) + insert + source.slice(endIndex);
}

function createMockLatex(
  latexSource: string,
  jobDescription: string
): string {
  const snippet = jobDescription.replace(/\s+/g, ' ').trim().slice(0, 140);
  const beginMarker = '\\begin{document}';
  const beginIndex = latexSource.indexOf(beginMarker);

  const banner = [
    '% ---------------------------------------------------------------',
    '% Tailored draft generated in mock mode (no OpenAI call).',
    `% Target role: ${snippet}`,
    '% ---------------------------------------------------------------',
    '\\begin{center}',
    '  \\small\\textbf{Tailored draft (demo mode)}',
    '\\end{center}',
    '',
  ].join('\n');

  const comments = [
    '',
    '% Mock tailoring suggestions:',
    ...MOCK_SUGGESTIONS.map((suggestion) => `% - ${suggestion}`),
    '',
  ].join('\n');

  const withBanner =
    beginIndex === -1
      ? latexSource
      : latexSource.slice(0, beginIndex + beginMarker.length) +
        '\n' +
        banner +
        latexSource.slice(beginIndex + beginMarker.length);

  return insertBeforeDocumentEnd(withBanner, comments);
}

export async function tailorResume(input: TailorInput): Promise<TailorOutput> {
  if (isMockMode()) {
    return {
      scoreBefore: 58,
      scoreAfter: 87,
      tailoredLatex: createMockLatex(
        input.latexSource,
        input.jobDescription
      ),
      suggestions: [...MOCK_SUGGESTIONS],
    };
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new AiProviderError(
      'The AI service is not configured. Add OPENAI_API_KEY or enable MOCK_EXTERNALS.'
    );
  }

  const client = new OpenAI({ apiKey });

  try {
    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
      temperature: 0.2,
      max_tokens: 8000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `JOB DESCRIPTION:\n${input.jobDescription}\n\nLATEX RESUME:\n${input.latexSource}`,
        },
      ],
    });

    const content = completion.choices[0]?.message?.content;

    if (!content) {
      throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
    }

    return parseModelOutput(content);
  } catch (error) {
    if (error instanceof AiProviderError) throw error;

    const reason = error instanceof Error ? error.message : 'unknown error';
    console.error('OpenAI tailoring request failed:', reason);
    throw new AiProviderError();
  }
}
