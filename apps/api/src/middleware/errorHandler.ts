import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { env, logger } from '../config/env';

export const publicRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX_PUBLIC,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

export const authRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX_AUTH,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
    return;
  }

  if (err?.code === 'P2002') {
    res.status(409).json({
      error: 'A record with that unique value already exists',
      target: err?.meta?.target,
    });
    return;
  }

  if (err?.code === 'P2025') {
    res.status(404).json({ error: 'Record not found' });
    return;
  }

  const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
  logger.error(
    {
      status,
      method: req.method,
      path: req.path,
      err: err?.message,
    },
    'Unhandled API error'
  );

  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err?.message || 'Request failed',
  });
}

export class AppError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}
