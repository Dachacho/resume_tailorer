import OpenAI from 'openai';
import { z } from 'zod';
import { isMockMode } from '../config/env.js';
import { AiProviderError } from '../lib/errors.js';

export interface TailorInput {
  resumeText: string;
  jobDescription: string;
}

export interface TailorOutput {
  scoreBefore: number;
  scoreAfter: number;
  tailoredResume: string;
  suggestions: string[];
  missingKeywords?: string[];
}

const DEFAULT_MODEL = 'gpt-4o-mini';
const MAX_RESUME_CHARS = 60_000;
const MAX_SUGGESTIONS = 8;

const modelOutputSchema = z.object({
  scoreBefore: z.number(),
  scoreAfter: z.number(),
  tailoredResume: z.string(),
  suggestions: z.array(z.string()),
  missingKeywords: z.array(z.string()).optional(),
});

const INVALID_RESPONSE_MESSAGE =
  'The AI service returned an invalid response. Please try again.';

const SYSTEM_PROMPT = `You are an expert resume editor who tailors resumes to a specific job description.

Rules:
- Never invent employers, job titles, dates, degrees, certifications, metrics, or experience that are not in the original resume.
- You may rephrase, reorder, and re-emphasize existing content, and mirror keywords from the job description only where the candidate's real experience supports them.
- Keep the resume truthful and ATS-friendly. Use clean Markdown.
- Score honestly: scoreBefore is how well the original resume matches the job, scoreAfter is the tailored version's match. Both are integers from 0 to 100.

Return ONLY a JSON object with this exact shape:
{
  "scoreBefore": 0-100 integer,
  "scoreAfter": 0-100 integer,
  "tailoredResume": "full tailored resume in Markdown",
  "suggestions": ["short actionable suggestion", "..."],
  "missingKeywords": ["job keywords the resume does not support", "..."]
}`;

function stripCodeFence(content: string): string {
  const trimmed = content.trim();
  if (!trimmed.startsWith('```')) return trimmed;

  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  return Math.min(100, Math.max(0, Math.round(value)));
}

/**
 * Validates and normalizes untrusted model output. Exported so the parsing
 * rules can be tested without a network call.
 */
export function parseModelOutput(content: string): TailorOutput {
  let json: unknown;

  try {
    json = JSON.parse(stripCodeFence(content));
  } catch {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  const parsed = modelOutputSchema.safeParse(json);

  if (!parsed.success) {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  const tailoredResume = parsed.data.tailoredResume.trim();
  const suggestions = parsed.data.suggestions
    .map((suggestion) => suggestion.trim())
    .filter((suggestion) => suggestion.length > 0)
    .slice(0, MAX_SUGGESTIONS);

  if (tailoredResume.length === 0 || suggestions.length === 0) {
    throw new AiProviderError(INVALID_RESPONSE_MESSAGE);
  }

  const missingKeywords = parsed.data.missingKeywords
    ?.map((keyword) => keyword.trim())
    .filter((keyword) => keyword.length > 0)
    .slice(0, 20);

  const output: TailorOutput = {
    scoreBefore: clampScore(parsed.data.scoreBefore),
    scoreAfter: clampScore(parsed.data.scoreAfter),
    tailoredResume,
    suggestions,
  };

  if (missingKeywords && missingKeywords.length > 0) {
    output.missingKeywords = missingKeywords;
  }

  return output;
}

function createMockOutput(input: TailorInput): TailorOutput {
  const excerpt = input.resumeText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, 40)
    .join('\n');

  return {
    scoreBefore: 58,
    scoreAfter: 87,
    tailoredResume: `# Tailored Resume

> Mock mode: this result was generated locally without calling OpenAI.

## Professional Summary

Resume tailored for the target role using only the experience already listed in the original document.

## Relevant Experience

${excerpt}

## Improvements Applied

- Reordered sections so the most job-relevant experience appears first.
- Mirrored terminology from the job description where the original resume supports it.
- Tightened bullet wording for clarity and impact without adding unlisted experience.
`,
    suggestions: [
      'Move the most relevant recent role to the top of the experience section.',
      'Add measurable outcomes to bullets where you already have the numbers.',
      'Mirror the job description\'s key terms in your summary and skills list.',
    ],
    missingKeywords: [],
  };
}

export async function tailorResume(input: TailorInput): Promise<TailorOutput> {
  if (isMockMode()) {
    return createMockOutput(input);
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new AiProviderError(
      'The AI service is not configured. Add OPENAI_API_KEY or enable MOCK_EXTERNALS.'
    );
  }

  const client = new OpenAI({ apiKey });
  const resumeText = input.resumeText.slice(0, MAX_RESUME_CHARS);

  try {
    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `JOB DESCRIPTION:\n${input.jobDescription}\n\nRESUME:\n${resumeText}`,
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
