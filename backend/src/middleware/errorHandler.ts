import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { InvalidFileContentError, UnsupportedFileTypeError } from '../utils/html.js';

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof UnsupportedFileTypeError) {
    res.status(415).json({ error: err.message });
    return;
  }

  if (err instanceof InvalidFileContentError) {
    res.status(400).json({ error: err.message });
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'Uploaded file exceeds the 5 MB size limit.' });
      return;
    }
    res.status(400).json({ error: `File upload error: ${err.message}` });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({
      error: firstIssue ? `${firstIssue.path.join('.') || 'input'}: ${firstIssue.message}` : 'Invalid request payload.',
      details: err.issues,
    });
    return;
  }

  console.error('Unhandled API error:', err);
  res.status(500).json({
    error: 'Internal server error. Check server logs and MySQL connection.',
  });
}
