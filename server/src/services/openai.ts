import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import OpenAI from 'openai';
import { z } from 'zod';
import { isProduction } from '../config/env.js';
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

const TAILORING_RULES = `You are an expert LaTeX resume editor who tailors resumes to a specific job description.

Rules:
- Return the FULL, complete, compilable LaTeX document, including the preamble and \\documentclass.
- Preserve the preamble, packages, custom commands, macros, fonts, and layout commands unless a change is strictly required to compile.
- Keep every bullet, section, project, and skill line. Reorder and reword freely, but never delete content.
- Only change resume content: reorder sections and bullets so the most relevant experience leads, reword for clarity and impact, and mirror keywords from the job description where the candidate's real experience supports them.
- Keep experience entries in reverse-chronological order, most recent first.
- Never invent employers, job titles, dates, degrees, certifications, metrics, skills, or experience that are not in the original document.
- Never add availability, shift, relocation, visa, language, or soft-skill claims unless they already appear in the original resume.
- Do not use the words junior, senior, lead, eager, passionate, enthusiastic, mindset, available, fluent, or team player unless they already appear in the original resume.
- If you add a summary, describe the candidate at their actual level. Do not call them junior, senior, or a lead unless the original resume already establishes that level.
- Keep it truthful, ATS-friendly, and valid LaTeX. Escape special characters correctly.
- Do not wrap the LaTeX in Markdown fences and do not add commentary outside the JSON response.
- Score honestly: scoreBefore is how well the original resume matches the job, scoreAfter is the tailored version's match. Both are integers from 0 to 100.`;

const SYSTEM_PROMPT = `${TAILORING_RULES}

Return ONLY a JSON object with this exact shape:
{
  "scoreBefore": 0-100 integer,
  "scoreAfter": 0-100 integer,
  "tailoredLatex": "full compilable LaTeX document as a JSON string",
  "suggestions": ["short actionable suggestion", "..."]
}`;

const GEMINI_SYSTEM_PROMPT = `${TAILORING_RULES}

Return exactly this plain-text format, with no Markdown fences and no commentary:
SCORE_BEFORE: <integer 0-100>
SCORE_AFTER: <integer 0-100>
SUGGESTIONS:
- <short actionable suggestion>
- <short actionable suggestion>
LATEX:
<full compilable LaTeX document>
END_LATEX`;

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

export function hasBalancedBraces(value: string): boolean {
  let depth = 0;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];

    if (character === '\\') {
      index += 1;
      continue;
    }

    if (character === '%') {
      const newline = value.indexOf('\n', index);
      if (newline === -1) break;
      index = newline;
      continue;
    }

    if (character === '{') depth += 1;
    if (character === '}') {
      depth -= 1;
      if (depth < 0) return false;
    }
  }

  return depth === 0;
}

export function isValidLatexDocument(value: string): boolean {
  return (
    value.includes('\\documentclass') &&
    value.includes('\\begin{document}') &&
    value.includes('\\end{document}') &&
    !value.includes('\u0000') &&
    hasBalancedBraces(value)
  );
}

/**
 * Validates and normalizes untrusted model output. Exported so parsing rules
 * can be tested without a network call.
 */
function countMacro(text: string, macro: string): number {
  return (text.match(new RegExp(`\\\\${macro}\\b`, 'g')) ?? []).length;
}

function preservePreamble(
  sourceLatex: string,
  tailoredLatex: string
): string {
  const sourceBody = sourceLatex.indexOf('\\begin{document}');
  const tailoredBody = tailoredLatex.indexOf('\\begin{document}');

  if (sourceBody === -1 || tailoredBody === -1) return tailoredLatex;

  return (
    sourceLatex.slice(0, sourceBody) +
    tailoredLatex.slice(tailoredBody)
  );
}

function ensureContentPreserved(
  sourceLatex: string,
  tailoredLatex: string
): void {
  for (const macro of [
    'resumeItem',
    'resumeSubheading',
    'resumeProjectHeading',
    'section',
  ]) {
    if (countMacro(tailoredLatex, macro) < countMacro(sourceLatex, macro)) {
      throw new AiProviderError(
        'The AI removed content from the resume. Your original file was not changed. Please try again.'
      );
    }
  }
}

export function parseGeminiOutput(
  content: string,
  sourceLatex?: string
): TailorOutput {
  if (content.trim().startsWith('{')) {
    return parseModelOutput(content, sourceLatex);
  }

  const latexMatch = content.match(
    /LATEX:\s*\n([\s\S]*?)\n\s*END_LATEX/i
  );

  if (!latexMatch) {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  const tailoredLatex = sourceLatex
    ? preservePreamble(
        sourceLatex,
        stripLatexFence((latexMatch[1] as string).trim())
      )
    : stripLatexFence((latexMatch[1] as string).trim());
  const scoreBefore = Number(
    content.match(/SCORE_BEFORE:\s*(\d+)/i)?.[1]
  );
  const scoreAfter = Number(
    content.match(/SCORE_AFTER:\s*(\d+)/i)?.[1]
  );

  if (
    Number.isNaN(scoreBefore) ||
    Number.isNaN(scoreAfter) ||
    tailoredLatex.length === 0
  ) {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  const suggestionsBlock =
    content.match(/SUGGESTIONS:\s*\n([\s\S]*?)\n\s*LATEX:/i)?.[1] ?? '';
  const suggestions = suggestionsBlock
    .split('\n')
    .map((line) => line.replace(/^\s*[-*]\s*/, '').trim())
    .filter((line) => line.length > 0)
    .slice(0, MAX_SUGGESTIONS);

  if (suggestions.length === 0) {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  if (!isValidLatexDocument(tailoredLatex)) {
    throw new AiProviderError(INVALID_LATEX_MESSAGE);
  }

  if (sourceLatex) {
    ensureContentPreserved(sourceLatex, tailoredLatex);
  }

  return {
    scoreBefore: clampScore(scoreBefore),
    scoreAfter: clampScore(scoreAfter),
    tailoredLatex,
    suggestions,
  };
}

export function parseModelOutput(
  content: string,
  sourceLatex?: string
): TailorOutput {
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

  const tailoredLatex = sourceLatex
    ? preservePreamble(
        sourceLatex,
        stripLatexFence(parsed.data.tailoredLatex)
      )
    : stripLatexFence(parsed.data.tailoredLatex);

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

  if (sourceLatex) {
    ensureContentPreserved(sourceLatex, tailoredLatex);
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

export type AiProvider = 'mock' | 'openai' | 'opencode-go' | 'gemini';

function hasUsableKey(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.length > 0 &&
    !trimmed.startsWith('your-') &&
    !trimmed.startsWith('sk-your-')
  );
}

let cachedOpenCodeToken: { token: string; expiresAt: number } | null = null;

/**
 * Reads the OpenCode Go credential that OpenCode stores locally. This makes
 * the local demo work with the user's OpenCode subscription without asking
 * them to copy a key. Never used in production, and can be disabled with
 * OPENCODE_GO_AUTO_AUTH=false.
 */
function getOpenCodeToken(): string | null {
  const fromEnv = process.env.OPENCODE_API_KEY?.trim();
  if (hasUsableKey(fromEnv)) return fromEnv as string;
  if (isProduction()) return null;
  if (process.env.OPENCODE_GO_AUTO_AUTH === 'false') return null;

  if (cachedOpenCodeToken && cachedOpenCodeToken.expiresAt > Date.now()) {
    return cachedOpenCodeToken.token;
  }

  const dbPath = path.join(
    os.homedir(),
    '.local',
    'share',
    'opencode',
    'opencode.db'
  );

  try {
    const token = execFileSync(
      'sqlite3',
      [
        '-readonly',
        dbPath,
        "SELECT json_extract(value,'$.access') || '|' || json_extract(value,'$.expires') FROM credential WHERE integration_id='opencode' AND active=1 LIMIT 1",
      ],
      { encoding: 'utf8', timeout: 2000 }
    ).trim();

    const [accessToken, expiresRaw] = token.split('|');
    const expiresAt = Number(expiresRaw);

    if (!accessToken) return null;
    if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) return null;

    cachedOpenCodeToken = {
      token: accessToken,
      expiresAt: Math.min(
        Date.now() + 5 * 60 * 1000,
        Number.isFinite(expiresAt) ? expiresAt : Number.POSITIVE_INFINITY
      ),
    };
    return accessToken;
  } catch {
    return null;
  }
}

export function resolveAiModel(): string {
  const provider = resolveAiProvider();

  if (provider === 'opencode-go') {
    return process.env.OPENCODE_GO_MODEL || 'deepseek-v4.1-flash';
  }

  if (provider === 'openai') {
    return process.env.OPENAI_MODEL || DEFAULT_MODEL;
  }

  if (provider === 'gemini') {
    return process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  }

  return 'mock';
}

export function resolveAiProvider(): AiProvider {
  const explicit = process.env.AI_PROVIDER;

  if (
    explicit === 'mock' ||
    explicit === 'openai' ||
    explicit === 'opencode-go' ||
    explicit === 'gemini'
  ) {
    return explicit;
  }

  if (process.env.NODE_ENV === 'test') return 'mock';
  if (hasUsableKey(process.env.GEMINI_API_KEY)) return 'gemini';
  if (getOpenCodeToken()) return 'opencode-go';
  if (hasUsableKey(process.env.OPENAI_API_KEY)) return 'openai';

  return 'mock';
}

async function tailorWithOpenCodeGo(input: TailorInput): Promise<TailorOutput> {
  const token = getOpenCodeToken();

  if (!token) {
    throw new AiProviderError(
      'OpenCode Go is not configured. Sign in to OpenCode or set OPENCODE_API_KEY.'
    );
  }

  const baseUrl = (
    process.env.OPENCODE_GO_BASE_URL || 'https://opencode.ai/zen/go/v1'
  ).replace(/\/+$/, '');
  const model = process.env.OPENCODE_GO_MODEL || 'deepseek-v4.1-flash';

  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'x-opencode-session': randomUUID(),
        },
        body: JSON.stringify({
          model,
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
        }),
        signal: AbortSignal.timeout(120_000),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        console.error(
          `OpenCode Go request failed: ${response.status} ${body.slice(0, 300)}`
        );
        if (response.status === 401 || response.status === 403) {
          cachedOpenCodeToken = null;
        }
        throw new AiProviderError();
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const content = payload.choices?.[0]?.message?.content;

      if (!content) {
        throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
      }

      return parseModelOutput(content, input.latexSource);
    } catch (error) {
      lastError = error;
      if (!(error instanceof AiProviderError)) {
        const reason =
          error instanceof Error ? error.message : 'unknown error';
        console.error('OpenCode Go transport failed:', reason);
      }
    }
  }

  if (lastError instanceof AiProviderError) throw lastError;
  throw new AiProviderError();
}

async function tailorWithGemini(input: TailorInput): Promise<TailorOutput> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new AiProviderError(
      'Gemini is not configured. Add GEMINI_API_KEY from Google AI Studio.'
    );
  }

  const baseUrl = (
    process.env.GEMINI_BASE_URL ||
    'https://generativelanguage.googleapis.com/v1beta/openai'
  ).replace(/\/+$/, '');
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 16000,
          messages: [
            { role: 'system', content: GEMINI_SYSTEM_PROMPT },
            {
              role: 'user',
              content: `JOB DESCRIPTION:\n${input.jobDescription}\n\nLATEX RESUME:\n${input.latexSource}`,
            },
          ],
        }),
        signal: AbortSignal.timeout(240_000),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        console.error(
          `Gemini request failed: ${response.status} ${body.slice(0, 300)}`
        );
        throw new AiProviderError();
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const content = payload.choices?.[0]?.message?.content;

      if (!content) {
        throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
      }

      return parseGeminiOutput(content, input.latexSource);
    } catch (error) {
      lastError = error;
      if (!(error instanceof AiProviderError)) {
        const reason =
          error instanceof Error ? error.message : 'unknown error';
        console.error('Gemini transport failed:', reason);
      }
    }
  }

  if (lastError instanceof AiProviderError) throw lastError;
  throw new AiProviderError();
}

async function tailorWithOpenAI(input: TailorInput): Promise<TailorOutput> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new AiProviderError(
      'The AI service is not configured. Add OPENAI_API_KEY or enable OpenCode Go.'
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

    return parseModelOutput(content, input.latexSource);
  } catch (error) {
    if (error instanceof AiProviderError) throw error;

    const reason = error instanceof Error ? error.message : 'unknown error';
    console.error('OpenAI tailoring request failed:', reason);
    throw new AiProviderError();
  }
}

export async function tailorResume(input: TailorInput): Promise<TailorOutput> {
  const provider = resolveAiProvider();

  if (provider === 'mock') {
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

  if (provider === 'opencode-go') {
    return tailorWithOpenCodeGo(input);
  }

  if (provider === 'gemini') {
    return tailorWithGemini(input);
  }

  return tailorWithOpenAI(input);
}
