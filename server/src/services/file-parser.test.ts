import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { extractResumeText } from './file-parser.js';
import { AppError } from '../lib/errors.js';

const { pdfTextMock, pdfDestroyMock, mammothMock } = vi.hoisted(() => ({
  pdfTextMock: vi.fn(),
  pdfDestroyMock: vi.fn(),
  mammothMock: vi.fn(),
}));

vi.mock('pdf-parse', () => ({
  PDFParse: class MockPdfParse {
    getText = pdfTextMock;
    destroy = pdfDestroyMock;
  },
}));

vi.mock('mammoth', () => ({
  default: { extractRawText: mammothMock },
}));

const pdfFile = {
  buffer: Buffer.from('%PDF-1.4'),
  mimetype: 'application/pdf',
  originalname: 'resume.pdf',
};

const docxFile = {
  buffer: Buffer.from('PK'),
  mimetype:
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  originalname: 'resume.docx',
};

describe('file parser', () => {
  beforeEach(() => {
    pdfDestroyMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('extracts and normalizes PDF text', async () => {
    pdfTextMock.mockResolvedValue({
      text: 'Jane Doe\r\n\r\n\r\nSoftware Engineer   \n',
    });

    const text = await extractResumeText(pdfFile);

    expect(text).toBe('Jane Doe\n\nSoftware Engineer');
    expect(pdfDestroyMock).toHaveBeenCalledTimes(1);
  });

  it('extracts DOCX text', async () => {
    mammothMock.mockResolvedValue({
      value: 'Jane Doe\nSoftware Engineer with 5 years of experience.',
    });

    const text = await extractResumeText(docxFile);

    expect(text).toContain('Software Engineer');
  });

  it('rejects an empty or scanned PDF with a clear 400', async () => {
    pdfTextMock.mockResolvedValue({ text: '   \n ' });

    await expect(extractResumeText(pdfFile)).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('scanned PDF'),
    });
  });

  it('rejects a PDF that is too short to be a resume', async () => {
    pdfTextMock.mockResolvedValue({ text: 'hi' });

    await expect(extractResumeText(pdfFile)).rejects.toBeInstanceOf(
      AppError
    );
  });

  it('wraps unreadable files in a safe 400', async () => {
    pdfTextMock.mockRejectedValue(new Error('Invalid PDF structure'));

    await expect(extractResumeText(pdfFile)).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('Could not read the uploaded file'),
    });
  });

  it('rejects password-protected DOCX parsing failures', async () => {
    mammothMock.mockRejectedValue(new Error('Encrypted document'));

    await expect(extractResumeText(docxFile)).rejects.toMatchObject({
      status: 400,
    });
  });
});
