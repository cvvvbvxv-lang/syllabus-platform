import type { Request, Response, NextFunction } from 'express';
import { verifyToken, type TokenPayload } from '../lib/crypto.js';
import { Fail } from '../lib/response.js';

export interface AuthRequest extends Request {
  user?: TokenPayload;
}

export function authenticateUser(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    Fail.unauthorized(res, 'No token provided. Please log in.');
    return;
  }
  const token = authHeader.slice(7);
  const decoded = verifyToken(token);
  if (!decoded) {
    Fail.unauthorized(res, 'Invalid or expired session token.');
    return;
  }
  req.user = decoded;
  next();
}

export function requireTeacher(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.user?.type !== 'teacher') {
    Fail.forbidden(res, 'This action requires a teacher account.');
    return;
  }
  next();
}

export function requireStudent(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.user?.type !== 'student') {
    Fail.forbidden(res, 'This action requires a student account.');
    return;
  }
  next();
}
