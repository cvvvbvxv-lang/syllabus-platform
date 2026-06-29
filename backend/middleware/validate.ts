import type { Request, Response, NextFunction } from 'express';
import { z, ZodSchema } from 'zod';
import { Fail } from '../lib/response.js';

/**
 * Middleware factory that validates `req.body` against a Zod schema.
 * On success, replaces req.body with the parsed (typed) data.
 * On failure, returns 400 with field-level error details.
 */
export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const issues = result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
      Fail.badRequest(res, `Validation failed — ${issues}`);
      return;
    }
    req.body = result.data;
    next();
  };
}

/**
 * Middleware factory that validates `req.query` against a Zod schema.
 */
export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const issues = result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
      Fail.badRequest(res, `Invalid query parameters — ${issues}`);
      return;
    }
    (req as any).validatedQuery = result.data;
    next();
  };
}

// ─── Shared Zod Schemas ────────────────────────────────────────────────────
export const z_teacherRegister = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const z_teacherLogin = z.object({
  email: z.string().email(),
  password: z.string().min(1, 'Password is required'),
});

export const z_studentLogin = z.object({
  studentId: z.string().min(1, 'Student ID is required').transform(s => s.toUpperCase().trim()),
  passcode: z.string().min(1, 'Passcode is required'),
});

export const z_createStudent = z.object({
  studentId: z.string().min(2).max(20).transform(s => s.toUpperCase().trim()),
  name: z.string().min(2, 'Name must be at least 2 characters'),
  passcode: z.string().min(4, 'Passcode must be at least 4 characters'),
  className: z.string().min(1, 'Class name is required'),
});

export const z_updateStudent = z.object({
  name: z.string().min(2).optional(),
  passcode: z.string().min(4).optional(),
  className: z.string().min(1).optional(),
});

export const z_createSyllabus = z.object({
  subject: z.string().min(1, 'Subject is required'),
  title: z.string().min(3, 'Title must be at least 3 characters'),
  description: z.string().min(5, 'Description is required'),
  resources: z.string().optional().default(''),
});

export const z_updateSyllabus = z.object({
  subject: z.string().min(1).optional(),
  title: z.string().min(3).optional(),
  description: z.string().min(5).optional(),
  resources: z.string().optional(),
});

export const z_updateProgress = z.object({
  syllabusId: z.string().min(1, 'syllabusId is required'),
  status: z.enum(['not_started', 'in_progress', 'completed']),
});

export const z_updateGrade = z.object({
  studentId: z.string().min(1),
  syllabusId: z.string().min(1),
  grade: z.string().optional().default(''),
  feedback: z.string().optional().default(''),
});

export const z_createFee = z.object({
  studentId: z.string().min(1),
  amount: z.number().positive('Amount must be a positive number'),
  description: z.string().min(3, 'Description is required'),
  dueDate: z.string().refine(v => !isNaN(Date.parse(v)), 'Invalid due date'),
});

export const z_updateFee = z.object({
  amount: z.number().positive().optional(),
  description: z.string().min(3).optional(),
  dueDate: z.string().refine(v => !isNaN(Date.parse(v)), 'Invalid due date').optional(),
});

export const z_payFee = z.object({
  method: z.enum(['upi', 'card']),
  upiTxRef: z.string().regex(/^\d{12}$/, 'UPI ref must be exactly 12 digits').optional(),
  cardName: z.string().optional(),
}).refine(
  d => d.method !== 'upi' || !!d.upiTxRef,
  { message: 'upiTxRef is required for UPI payments', path: ['upiTxRef'] }
);
