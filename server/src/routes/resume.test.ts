import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { signToken } from '../lib/jwt.js';
import { UsageLimitError } from '../lib/errors.js';
import {
  createDbMock,
  createResumeRow,
  type DbMock,
} from '../test/db-mock.js';

const {
  mockGetDb,
  enforceUsageLimitMock,
  incrementUsageMock,
  extractResumeTextMock,
  tailorResumeMock,
} = vi.hoisted(() => ({
  mockGetDb: vi.fn(),
  enforceUsageLimitMock: vi.fn(),
  incrementUsageMock: vi.fn(),
  extractResumeTextMock: vi.fn(),
  tailorResumeMock: vi.fn(),
}));

vi.mock('../db/index.js', () => ({
  getDb: mockGetDb,
  closeDb: vi.fn(),
}));

vi.mock('../lib/usage.js', () => ({
  FREE_MONTHLY_LIMIT: 3,
  enforceUsageLimit: enforceUsageLimitMock,
  incrementUsage: incrementUsageMock,
  loadUsage: vi.fn(),
  syncMonthlyUsage: vi.fn(),
  needsMonthlyReset: vi.fn(),
  startOfNextMonth: vi.fn(),
}));

vi.mock('../services/file-parser.js', () => ({
  extractResumeText: extractResumeTextMock,
  ALLOWED_MIME_TYPES: new Set([
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ]),
  ALLOWED_EXTENSIONS: new Set(['.pdf', '.docx']),
}));

vi.mock('../services/openai.js', () => ({
  tailorResume: tailorResumeMock,
}));

const validJobDescription =
  'We are hiring a senior backend engineer to build PostgreSQL APIs.';

const token = signToken('user-1');
const authHeader = `Bearer ${token}`;

const pdfBuffer = Buffer.from('%PDF-1.4 fake pdf content');

describe('resume routes', () => {
  const app = createApp();
  let dbMock: DbMock;

  beforeEach(() => {
    dbMock = createDbMock();
    mockGetDb.mockReturnValue(dbMock.db);
    enforceUsageLimitMock.mockResolvedValue({
      userId: 'user-1',
      plan: 'free',
      usedThisMonth: 1,
      limit: 3,
    });
    incrementUsageMock.mockResolvedValue(2);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /api/resume/tailor', () => {
    it('requires authentication', async () => {
      const res = await request(app)
        .post('/api/resume/tailor')
        .field('jobDescription', validJobDescription);

      expect(res.status).toBe(401);
    });

    it('rejects a missing resume file', async () => {
      const res = await request(app)
        .post('/api/resume/tailor')
        .set('Authorization', authHeader)
        .field('jobDescription', validJobDescription);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Resume file is required (PDF or DOCX).');
    });

    it('rejects a file with a disallowed extension and MIME type', async () => {
      const res = await request(app)
        .post('/api/resume/tailor')
        .set('Authorization', authHeader)
        .field('jobDescription', validJobDescription)
        .attach('resume', Buffer.from('plain text'), {
          filename: 'resume.txt',
          contentType: 'text/plain',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Only PDF and DOCX files are allowed.');
      expect(extractResumeTextMock).not.toHaveBeenCalled();
    });

    it('rejects a .pdf filename with a non-PDF MIME type', async () => {
      const res = await request(app)
        .post('/api/resume/tailor')
        .set('Authorization', authHeader)
        .field('jobDescription', validJobDescription)
        .attach('resume', pdfBuffer, {
          filename: 'resume.pdf',
          contentType: 'application/octet-stream',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Only PDF and DOCX files are allowed.');
    });

    it('rejects a resume larger than 10 MB with 413', async () => {
      const oversized = Buffer.alloc(10 * 1024 * 1024 + 1);

      const res = await request(app)
        .post('/api/resume/tailor')
        .set('Authorization', authHeader)
        .field('jobDescription', validJobDescription)
        .attach('resume', oversized, {
          filename: 'resume.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(413);
      expect(res.body.error).toBe(
        'File too large. Maximum size is 10 MB.'
      );
    });

    it('rejects a missing job description', async () => {
      const res = await request(app)
        .post('/api/resume/tailor')
        .set('Authorization', authHeader)
        .attach('resume', pdfBuffer, {
          filename: 'resume.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Job description is required.');
    });

    it('rejects a job description shorter than 20 characters', async () => {
      const res = await request(app)
        .post('/api/resume/tailor')
        .set('Authorization', authHeader)
        .field('jobDescription', 'too short')
        .attach('resume', pdfBuffer, {
          filename: 'resume.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('at least 20 characters');
    });

    it('rejects a job description longer than 20,000 characters', async () => {
      const res = await request(app)
        .post('/api/resume/tailor')
        .set('Authorization', authHeader)
        .field('jobDescription', 'a'.repeat(20_001))
        .attach('resume', pdfBuffer, {
          filename: 'resume.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('20,000 characters');
    });

    it('enforces the monthly limit before calling the AI', async () => {
      extractResumeTextMock.mockResolvedValue(
        'Jane Doe, senior software engineer with PostgreSQL experience.'
      );
      enforceUsageLimitMock.mockRejectedValue(new UsageLimitError());

      const res = await request(app)
        .post('/api/resume/tailor')
        .set('Authorization', authHeader)
        .field('jobDescription', validJobDescription)
        .attach('resume', pdfBuffer, {
          filename: 'resume.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe(
        'Free plan limit reached (3/month). Upgrade to Pro for unlimited.'
      );
      expect(tailorResumeMock).not.toHaveBeenCalled();
      expect(dbMock.insert).not.toHaveBeenCalled();
    });

    it('returns a tailored result and increments usage', async () => {
      extractResumeTextMock.mockResolvedValue(
        'Jane Doe, senior software engineer with PostgreSQL experience.'
      );
      tailorResumeMock.mockResolvedValue({
        scoreBefore: 58,
        scoreAfter: 87,
        tailoredResume: '# Jane Doe\n\nSenior backend engineer.',
        suggestions: ['Lead with impact'],
      });
      const saved = createResumeRow({
        id: 'resume-1',
        scoreBefore: 58,
        scoreAfter: 87,
        resultMarkdown: '# Jane Doe\n\nSenior backend engineer.',
        suggestions: ['Lead with impact'],
      });
      dbMock.queueInsert([saved]);

      const res = await request(app)
        .post('/api/resume/tailor')
        .set('Authorization', authHeader)
        .field('jobDescription', validJobDescription)
        .attach('resume', pdfBuffer, {
          filename: 'resume.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: 'resume-1',
        scoreBefore: 58,
        scoreAfter: 87,
        tailoredResume: '# Jane Doe\n\nSenior backend engineer.',
        suggestions: ['Lead with impact'],
        createdAt: '2026-05-01T12:00:00.000Z',
      });

      expect(extractResumeTextMock).toHaveBeenCalledTimes(1);
      expect(tailorResumeMock).toHaveBeenCalledWith({
        resumeText:
          'Jane Doe, senior software engineer with PostgreSQL experience.',
        jobDescription: validJobDescription,
      });
      expect(incrementUsageMock).toHaveBeenCalledWith('user-1');

      const inserted = dbMock.insertValuesCalls[0] as Record<
        string,
        unknown
      >;
      expect(inserted.userId).toBe('user-1');
      expect(inserted.originalFilename).toBe('resume.pdf');
      expect(inserted.suggestions).toEqual(['Lead with impact']);
    });
  });

  describe('GET /api/resume/history', () => {
    it('requires authentication', async () => {
      const res = await request(app).get('/api/resume/history');
      expect(res.status).toBe(401);
    });

    it('returns the user history newest first with a clamped limit', async () => {
      const rows = [
        createResumeRow({ id: 'resume-2' }),
        createResumeRow({
          id: 'resume-1',
          suggestions: null,
          scoreBefore: null,
          scoreAfter: null,
          resultMarkdown: null,
        }),
      ];
      dbMock.queueSelect(rows);

      const res = await request(app)
        .get('/api/resume/history?limit=500')
        .set('Authorization', authHeader);

      expect(res.status).toBe(200);
      expect(res.body.history).toHaveLength(2);
      expect(res.body.history[0].id).toBe('resume-2');
      expect(res.body.history[1]).toMatchObject({
        id: 'resume-1',
        suggestions: null,
        scoreBefore: null,
      });
      expect(dbMock.selectLimitCalls).toContain(100);
      expect(dbMock.getOrderByCallCount()).toBe(1);
    });

    it('uses the default limit when none is provided', async () => {
      dbMock.queueSelect([]);

      const res = await request(app)
        .get('/api/resume/history')
        .set('Authorization', authHeader);

      expect(res.status).toBe(200);
      expect(res.body.history).toEqual([]);
      expect(dbMock.selectLimitCalls).toContain(50);
    });

    it('rejects a non-numeric limit', async () => {
      const res = await request(app)
        .get('/api/resume/history?limit=abc')
        .set('Authorization', authHeader);

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('limit must be a number');
    });
  });
});
