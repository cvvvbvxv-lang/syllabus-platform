import type { Request, Response, NextFunction } from 'express';
import { Fail } from '../lib/response.js';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction   // eslint-disable-line @typescript-eslint/no-unused-vars
): void {
  if (res.headersSent) return;

  console.error(`[ERROR] ${req.method} ${req.path}`, err instanceof Error ? err.message : err);

  // Attempt to parse structured Firestore-style errors
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed?.error) {
        Fail.internal(res, parsed.error);
        return;
      }
    } catch {
      // not a structured JSON error — fall through
    }
    Fail.internal(res, err.message);
    return;
  }

  Fail.internal(res);
}
