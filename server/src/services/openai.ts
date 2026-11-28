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

const STOPWORDS = new Set(
  `a an and are as at be by for from has have how in into is it its job of on or our
  that the their they this to us we will with you your role roles company team teams
  work working experience experienced skills skill knowledge ability able strong
  excellent good great plus preferred required requirements responsibilities
  description looking join growing help keep new using build building years year
  candidate candidates position opportunity benefits salary apply application`
    .split(/\s+/)
    .filter(Boolean)
);

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) ?? [];
}

function jobKeywords(jobDescription: string): string[] {
  const counts = new Map<string, number>();

  for (const token of tokenize(jobDescription)) {
    if (STOPWORDS.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([token]) => token)
    .slice(0, 40);
}

function scoreLine(line: string, keywords: string[]): number {
  const lower = line.toLowerCase();
  let score = 0;

  for (const keyword of keywords) {
    if (lower.includes(keyword)) score += 1;
  }

  return score;
}

function reorderSlots(
  lines: string[],
  indices: number[],
  keywords: string[]
): number {
  if (indices.length < 2) return 0;

  const entries = indices.map((index) => ({
    index,
    line: lines[index] as string,
    score: scoreLine(lines[index] as string, keywords),
  }));

  const sorted = [...entries].sort(
    (a, b) => b.score - a.score || a.index - b.index
  );

  let moved = 0;

  sorted.forEach((entry, position) => {
    const slot = indices[position] as number;
    if (lines[slot] !== entry.line) moved += 1;
    lines[slot] = entry.line;
  });

  return moved;
}

function isListStart(trimmed: string): boolean {
  return (
    trimmed === '\\resumeItemListStart' ||
    trimmed.startsWith('\\begin{itemize}')
  );
}

function isListEnd(trimmed: string): boolean {
  return (
    trimmed === '\\resumeItemListEnd' ||
    trimmed.startsWith('\\end{itemize}')
  );
}

function isListItem(trimmed: string): boolean {
  return trimmed.startsWith('\\resumeItem{') || trimmed.startsWith('\\item');
}

/**
 * Demo tailoring without an AI call: reorder single-line bullets inside each
 * itemize/resumeItem group by keyword overlap with the posting. This is a real,
 * deterministic edit to the document (not a decorative banner) while every
 * fact, employer, date, and metric stays untouched.
 */
function createMockLatex(
  latexSource: string,
  jobDescription: string
): string {
  const keywords = jobKeywords(jobDescription);
  const matched = keywords.filter((keyword) =>
    latexSource.toLowerCase().includes(keyword)
  );

  if (keywords.length === 0) return latexSource;

  const lines = latexSource.split('\n');
  let moved = 0;
  let inList = false;
  let itemIndices: number[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = (lines[index] as string).trim();

    if (isListStart(trimmed)) {
      inList = true;
      itemIndices = [];
      continue;
    }

    if (isListEnd(trimmed)) {
      moved += reorderSlots(lines, itemIndices, keywords);
      inList = false;
      itemIndices = [];
      continue;
    }

    if (inList && isListItem(trimmed)) {
      itemIndices.push(index);
    }
  }

  const header = [
    '% Tailored locally in demo mode (no AI call).',
    `% Relevance pass: reordered ${moved} resume line${moved === 1 ? '' : 's'} for this posting.`,
    matched.length > 0 ? `% Matched keywords: ${matched.slice(0, 10).join(', ')}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const bodyIndex = lines.findIndex((line) =>
    line.includes('\\begin{document}')
  );

  if (bodyIndex !== -1) {
    lines.splice(bodyIndex + 1, 0, header);
  }

  return lines.join('\n');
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
