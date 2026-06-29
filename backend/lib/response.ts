import type { Response } from 'express';

export interface ApiMeta {
  total?: number;
  page?: number;
  pageSize?: number;
  [key: string]: unknown;
}

export interface ApiSuccess<T = unknown> {
  success: true;
  data: T;
  meta?: ApiMeta;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

export function ok<T>(res: Response, data: T, meta?: ApiMeta, status = 200): void {
  const body: ApiSuccess<T> = { success: true, data };
  if (meta) body.meta = meta;
  res.status(status).json(body);
}

export function created<T>(res: Response, data: T): void {
  ok(res, data, undefined, 201);
}

export function fail(
  res: Response,
  status: number,
  code: string,
  message: string
): void {
  const body: ApiError = { success: false, error: { code, message } };
  res.status(status).json(body);
}

// Convenience wrappers
export const Fail = {
  badRequest: (res: Response, message: string) => fail(res, 400, 'BAD_REQUEST', message),
  unauthorized: (res: Response, message = 'Authentication required.') => fail(res, 401, 'UNAUTHORIZED', message),
  forbidden: (res: Response, message = 'You do not have permission for this action.') => fail(res, 403, 'FORBIDDEN', message),
  notFound: (res: Response, message = 'Resource not found.') => fail(res, 404, 'NOT_FOUND', message),
  conflict: (res: Response, message: string) => fail(res, 409, 'CONFLICT', message),
  tooMany: (res: Response) => fail(res, 429, 'RATE_LIMITED', 'Too many requests. Please slow down.'),
  internal: (res: Response, message = 'An internal error occurred. Please try again.') => fail(res, 500, 'INTERNAL_ERROR', message),
};
