import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AppError } from '../lib/errors.js';
import { MAX_LATEX_CHARACTERS } from '../lib/constants.js';

const COMPILE_TIMEOUT_MS = 180_000;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const CACHE_LIMIT = 40;

const pdfCache = new Map<string, Buffer>();

function tectonicPath(): string {
  return process.env.TECTONIC_PATH || 'tectonic';
}

/**
 * Tectonic uses XeTeX. A few pdfTeX-only primitives are common in resumes
 * (glyphtounicode / pdfgentounicode); skip them for the preview compile rather
 * than failing the whole document.
 */
export function makeXeTexCompatible(source: string): string {
  return source
    .replace(
      /^\s*\\input\{glyphtounicode\}\s*$/gm,
      '% glyphtounicode skipped for XeTeX preview'
    )
    .replace(
      /^\s*\\pdfglyphtounicode\{[^}]*\}\s*$/gm,
      '% pdfglyphtounicode skipped for XeTeX preview'
    )
    .replace(
      /^\s*\\pdfgentounicode\s*=\s*1\s*$/gm,
      '% pdfgentounicode skipped for XeTeX preview'
    );
}

function extractCompilerError(log: string, tempDir: string): string {
  const lines = log.split('\n');
  const index = lines.findIndex((line) => line.startsWith('!'));
  const relevant = index === -1 ? lines.slice(-8) : lines.slice(index, index + 4);

  return relevant
    .join('\n')
    .split(tempDir)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 700);
}

function runTectonic(
  texPath: string,
  cwd: string
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      tectonicPath(),
      ['--untrusted', '--keep-logs', '-o', cwd, texPath],
      {
        cwd,
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(new AppError(504, 'PDF compilation timed out. Try a smaller document.'));
    }, COMPILE_TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout = (stdout + chunk.toString()).slice(-20_000);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-20_000);
    });

    child.on('error', (error: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error.code === 'ENOENT') {
        reject(
          new AppError(
            503,
            'PDF preview is not available. Install tectonic and set TECTONIC_PATH.'
          )
        );
        return;
      }
      reject(error);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

/**
 * Compiles a LaTeX document to PDF with Tectonic in a temporary directory.
 * Shell escape is disabled with --untrusted. Results are cached by source hash.
 */
export async function compileLatexToPdf(source: string): Promise<Buffer> {
  const normalized = source
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();

  if (normalized.length === 0) {
    throw new AppError(400, 'LaTeX source is required.');
  }

  if (normalized.length > MAX_LATEX_CHARACTERS) {
    throw new AppError(
      400,
      `LaTeX is too long to compile. Maximum length is ${MAX_LATEX_CHARACTERS.toLocaleString(
        'en-US'
      )} characters.`
    );
  }

  if (
    !normalized.includes('\\documentclass') ||
    !normalized.includes('\\begin{document}') ||
    !normalized.includes('\\end{document}')
  ) {
    throw new AppError(
      400,
      'This is not a complete LaTeX document. Include \\documentclass, \\begin{document}, and \\end{document}.'
    );
  }

  const compatible = makeXeTexCompatible(normalized);
  const hash = createHash('sha256').update(compatible).digest('hex');
  const cached = pdfCache.get(hash);
  if (cached) return cached;

  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'resume-pdf-'));

  try {
    const texPath = path.join(tempDir, 'main.tex');
    await writeFile(texPath, compatible, 'utf8');

    const result = await runTectonic(texPath, tempDir);
    const pdfPath = path.join(tempDir, 'main.pdf');
    let pdf: Buffer;

    try {
      pdf = await readFile(pdfPath);
    } catch {
      const log = await readFile(path.join(tempDir, 'main.log'), 'utf8').catch(
        () => ''
      );
      const detail = extractCompilerError(
        `${result.stdout}\n${result.stderr}\n${log}`,
        tempDir
      );
      throw new AppError(
        422,
        detail
          ? `LaTeX compilation failed: ${detail}`
          : 'LaTeX compilation failed. Check the document packages and syntax.'
      );
    }

    if (pdf.byteLength === 0 || pdf.byteLength > MAX_PDF_BYTES) {
      throw new AppError(422, 'The compiled PDF is empty or too large.');
    }

    pdfCache.set(hash, pdf);
    if (pdfCache.size > CACHE_LIMIT) {
      const oldest = pdfCache.keys().next().value;
      if (oldest) pdfCache.delete(oldest);
    }

    return pdf;
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Exposed for tests. */
export function clearPdfCache(): void {
  pdfCache.clear();
}
