import path from 'node:path';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import { AppError } from '../lib/errors.js';

export interface ResumeFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}

const MIN_TEXT_LENGTH = 20;

const EMPTY_TEXT_MESSAGE =
  'Could not extract text from the resume. If this is a scanned PDF, upload a text-based PDF or DOCX file.';

export const PDF_MIME_TYPE = 'application/pdf';
export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const ALLOWED_MIME_TYPES = new Set([
  PDF_MIME_TYPE,
  DOCX_MIME_TYPE,
]);

export const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx']);

function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isPdf(file: ResumeFile): boolean {
  return (
    file.mimetype === PDF_MIME_TYPE ||
    path.extname(file.originalname).toLowerCase() === '.pdf'
  );
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({
    data: new Uint8Array(buffer),
    verbosity: 0,
  });

  try {
    const result = await parser.getText();
    return result.pages?.length
      ? result.pages.map((page) => page.text).join('\n\n')
      : result.text;
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

async function extractDocxText(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

export async function extractResumeText(file: ResumeFile): Promise<string> {
  let rawText: string;

  try {
    rawText = isPdf(file)
      ? await extractPdfText(file.buffer)
      : await extractDocxText(file.buffer);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown error';
    console.error('Resume text extraction failed:', reason);
    throw new AppError(
      400,
      'Could not read the uploaded file. Make sure it is a valid PDF or DOCX and is not password-protected.'
    );
  }

  const text = normalizeText(rawText);

  if (text.length < MIN_TEXT_LENGTH) {
    throw new AppError(400, EMPTY_TEXT_MESSAGE);
  }

  return text;
}
