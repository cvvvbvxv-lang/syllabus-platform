import type { Request, Response, NextFunction } from 'express';
import { Fail } from '../lib/response.js';

interface WindowEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, WindowEntry>();

// Clean up stale entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  store.forEach((entry, key) => {
    if (now > entry.resetAt) store.delete(key);
  });
}, 5 * 60 * 1000);

/**
 * Sliding-window rate limiter factory.
 * @param maxRequests  Maximum number of requests allowed in the window
 * @param windowMs     Window duration in milliseconds
 * @param keyFn        Function to derive the rate limit key from a request (default: IP)
 */
export function rateLimiter(
  maxRequests: number,
  windowMs: number,
  keyFn?: (req: Request) => string
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
    const key = keyFn ? keyFn(req) : `${req.method}:${req.path}:${ip}`;
    const now = Date.now();

    let entry = store.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      store.set(key, entry);
    }

    entry.count++;

    // Set standard rate limit headers
    res.setHeader('X-RateLimit-Limit', maxRequests);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, maxRequests - entry.count));
    res.setHeader('X-RateLimit-Reset', Math.ceil(entry.resetAt / 1000));

    if (entry.count > maxRequests) {
      Fail.tooMany(res);
      return;
    }

    next();
  };
}

// Pre-built limiters
export const authLimiter    = rateLimiter(10, 60_000);   // 10/min for login/register
export const writeLimiter   = rateLimiter(60, 60_000);   // 60/min for mutations
export const readLimiter    = rateLimiter(120, 60_000);  // 120/min for reads
export const paymentLimiter = rateLimiter(5, 60_000);    // 5/min for payments
