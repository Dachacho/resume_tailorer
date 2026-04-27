import { Request, Response, NextFunction } from 'express';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  console.error('Error:', err);

  if (err.message === 'Only PDF and DOCX files allowed') {
    return res.status(400).json({ error: err.message });
  }

  if (err.message.includes('limit reached')) {
    return res.status(403).json({ error: err.message });
  }

  res.status(500).json({ error: 'Internal server error' });
}
