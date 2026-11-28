import { AppError } from '../lib/errors.js';
import { MAX_LATEX_CHARACTERS } from '../lib/constants.js';

export interface ResumeFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}

export const ALLOWED_EXTENSIONS = new Set(['.tex']);

const MIN_LATEX_LENGTH = 40;

const INVALID_LATEX_MESSAGE =
  'This does not look like a complete LaTeX resume. Include \\documentclass, \\begin{document}, and \\end{document}.';

/**
 * Decodes an uploaded .tex file. LaTeX source is plain UTF-8 text, so there is
 * no format conversion to do — only validation and light newline cleanup.
 */
export async function readLatexSource(file: ResumeFile): Promise<string> {
  if (file.buffer.length === 0) {
    throw new AppError(400, 'The uploaded .tex file is empty.');
  }

  if (file.buffer.includes(0)) {
    throw new AppError(
      400,
      'The uploaded file contains binary data. Upload the LaTeX source (.tex), not a PDF or compiled output.'
    );
  }

  let source: string;

  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer);
  } catch {
    throw new AppError(400, 'The .tex file must be UTF-8 text.');
  }

  source = source
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();

  if (source.length < MIN_LATEX_LENGTH) {
    throw new AppError(400, 'The uploaded .tex file is too short to be a resume.');
  }

  if (source.length > MAX_LATEX_CHARACTERS) {
    throw new AppError(
      400,
      `The .tex file is too long to tailor. Maximum length is ${MAX_LATEX_CHARACTERS.toLocaleString(
        'en-US'
      )} characters.`
    );
  }

  if (
    !source.includes('\\documentclass') ||
    !source.includes('\\begin{document}') ||
    !source.includes('\\end{document}')
  ) {
    throw new AppError(400, INVALID_LATEX_MESSAGE);
  }

  return source;
}
