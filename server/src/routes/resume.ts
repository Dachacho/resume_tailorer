import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { tailoredResumes, type TailoredResume } from '../db/schema.js';
import { asyncHandler } from '../lib/async-handler.js';
import {
  ALLOWED_EXTENSIONS,
  readLatexSource,
} from '../services/file-parser.js';
import {
  DEFAULT_HISTORY_LIMIT,
  MAX_HISTORY_LIMIT,
  MAX_JOB_DESCRIPTION_LENGTH,
  MAX_RESUME_FILE_SIZE_BYTES,
  MIN_JOB_DESCRIPTION_LENGTH,
} from '../lib/constants.js';
import { AppError, InvalidFileTypeError } from '../lib/errors.js';
import { enforceUsageLimit, incrementUsage } from '../lib/usage.js';
import { auth, type AuthRequest } from '../middleware/auth.js';
import { tailorResume } from '../services/openai.js';
import { compileLatexToPdf } from '../services/latex-compiler.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RESUME_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(extension)) {
      return callback(new InvalidFileTypeError());
    }

    callback(null, true);
  },
});

function uploadSingleResume(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  upload.single('resume')(req, res, (error: unknown) => {
    if (error) return next(error);
    next();
  });
}

function parseJobDescription(raw: unknown): string {
  const jobDescription = typeof raw === 'string' ? raw.trim() : '';

  if (jobDescription.length === 0) {
    throw new AppError(400, 'Job description is required.');
  }

  if (jobDescription.length < MIN_JOB_DESCRIPTION_LENGTH) {
    throw new AppError(
      400,
      `Job description must be at least ${MIN_JOB_DESCRIPTION_LENGTH} characters.`
    );
  }

  if (jobDescription.length > MAX_JOB_DESCRIPTION_LENGTH) {
    throw new AppError(
      400,
      `Job description must be ${MAX_JOB_DESCRIPTION_LENGTH.toLocaleString(
        'en-US'
      )} characters or fewer.`
    );
  }

  return jobDescription;
}

function parseHistoryLimit(raw: unknown): number {
  if (raw === undefined) return DEFAULT_HISTORY_LIMIT;

  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw new AppError(
      400,
      `limit must be a number between 1 and ${MAX_HISTORY_LIMIT}.`
    );
  }

  return Math.min(MAX_HISTORY_LIMIT, Math.max(1, Number(raw)));
}

function toHistoryItem(row: TailoredResume) {
  return {
    id: row.id,
    originalFilename: row.originalFilename,
    jobDescription: row.jobDescription,
    scoreBefore: row.scoreBefore,
    scoreAfter: row.scoreAfter,
    sourceLatex: row.sourceLatex,
    tailoredLatex: row.tailoredLatex,
    suggestions: row.suggestions,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
  };
}

const compileRequests = new Map<string, number[]>();

function assertCompileAllowed(userId: string): void {
  const now = Date.now();
  const recent = (compileRequests.get(userId) ?? []).filter(
    (timestamp) => now - timestamp < 60_000
  );

  if (recent.length >= 10) {
    throw new AppError(
      429,
      'Too many PDF compilations. Wait a minute and try again.'
    );
  }

  recent.push(now);
  compileRequests.set(userId, recent);
}

router.post(
  '/compile',
  auth,
  asyncHandler(async (req, res) => {
    const { userId } = req as AuthRequest;
    assertCompileAllowed(userId);

    const latex =
      typeof req.body?.latex === 'string' ? req.body.latex.trim() : '';

    if (!latex) {
      throw new AppError(400, 'LaTeX source is required.');
    }

    const pdf = await compileLatexToPdf(latex);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'inline; filename="resume.pdf"'
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdf);
  })
);

router.post(
  '/tailor',
  auth,
  uploadSingleResume,
  asyncHandler(async (req, res) => {
    const { userId } = req as AuthRequest;
    const file = req.file;

    if (!file) {
      throw new AppError(400, 'LaTeX resume file is required (.tex).');
    }

    const jobDescription = parseJobDescription(req.body?.jobDescription);
    const latexSource = await readLatexSource({
      buffer: file.buffer,
      mimetype: file.mimetype,
      originalname: file.originalname,
    });

    await enforceUsageLimit(userId);

    const result = await tailorResume({ latexSource, jobDescription });
    const db = getDb();

    const insertedRows = await db
      .insert(tailoredResumes)
      .values({
        userId,
        originalFilename: file.originalname,
        jobDescription,
        scoreBefore: result.scoreBefore,
        scoreAfter: result.scoreAfter,
        sourceLatex: latexSource,
        tailoredLatex: result.tailoredLatex,
        suggestions: result.suggestions,
      })
      .returning();

    const saved = insertedRows[0];

    if (!saved) {
      throw new Error('Failed to persist the tailored resume');
    }

    await incrementUsage(userId);

    res.json({
      id: saved.id,
      scoreBefore: saved.scoreBefore,
      scoreAfter: saved.scoreAfter,
      tailoredLatex: saved.tailoredLatex,
      suggestions: saved.suggestions ?? [],
      createdAt: (saved.createdAt ?? new Date()).toISOString(),
    });
  })
);

router.get(
  '/history',
  auth,
  asyncHandler(async (req, res) => {
    const { userId } = req as AuthRequest;
    const limit = parseHistoryLimit(req.query.limit);

    const rows = await getDb()
      .select()
      .from(tailoredResumes)
      .where(eq(tailoredResumes.userId, userId))
      .orderBy(desc(tailoredResumes.createdAt))
      .limit(limit);

    res.json({ history: rows.map(toHistoryItem) });
  })
);

export { router as resumeRouter };
