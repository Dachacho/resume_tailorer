import type { NextFunction, Request, Response } from 'express';

/**
 * Logs method, path, status, and duration. Bodies and query strings are never
 * logged so resumes, tokens, and OAuth codes stay out of the logs.
 */
export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (process.env.NODE_ENV === 'test') {
    return next();
  }

  const startedAt = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - startedAt;
    console.log(
      `${req.method} ${req.baseUrl}${req.path} ${res.statusCode} ${duration}ms`
    );
  });

  next();
}
