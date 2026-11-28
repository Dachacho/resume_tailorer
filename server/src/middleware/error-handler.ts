import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AppError } from '../lib/errors.js';

interface BodyParserError extends Error {
  status?: number;
  type?: string;
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res
        .status(413)
        .json({ error: 'File too large. Maximum size is 10 MB.' });
    }

    return res.status(400).json({ error: 'Could not process the upload.' });
  }

  const bodyError = err as BodyParserError;

  if (bodyError.type === 'entity.too.large') {
    return res
      .status(413)
      .json({ error: 'Request body is too large.' });
  }

  if (bodyError instanceof SyntaxError && bodyError.status === 400) {
    return res.status(400).json({ error: 'Malformed JSON body.' });
  }

  console.error('Unhandled error:', err);

  res.status(500).json({ error: 'Internal server error' });
}
