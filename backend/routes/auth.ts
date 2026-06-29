import { Router } from 'express';
import {
  doc, getDoc, setDoc, getDocs, collection, query, where
} from '../../mock-firebase.js';
import type { DbContext } from '../lib/db.js';
import { hashPassword, generateToken } from '../lib/crypto.js';
import { ok, created, Fail } from '../lib/response.js';
import { authenticateUser, type AuthRequest } from '../middleware/auth.js';
import { validateBody, z_teacherRegister, z_teacherLogin, z_studentLogin } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { createAuditLogger } from '../middleware/auditLog.js';

export function authRouter(ctx: DbContext): Router {
  const router = Router();
  const audit = createAuditLogger(ctx);

  // ─── Teacher Register ─────────────────────────────────────────────────────
  router.post(
    '/teacher/register',
    authLimiter,
    validateBody(z_teacherRegister),
    async (req: AuthRequest, res, next) => {
      try {
        const { name, email, password } = req.body;
        const id = email.toLowerCase();
        const teacherRef = doc(ctx.db, 'teachers', id);
        const snap = await getDoc(teacherRef);
        if (snap.exists()) return Fail.conflict(res, 'A teacher with this email already exists.');

        const newTeacher = {
          id, name, email: id,
          passwordHash: hashPassword(password),
          createdAt: new Date().toISOString(),
        };
        await setDoc(teacherRef, newTeacher);

        const token = generateToken({ id, type: 'teacher' });
        await audit(req, 'REGISTER', 'teachers', id);
        return created(res, { token, user: { id, name, email: id, type: 'teacher' } });
      } catch (e) { next(e); }
    }
  );

  // ─── Teacher Login ─────────────────────────────────────────────────────────
  router.post(
    '/teacher/login',
    authLimiter,
    validateBody(z_teacherLogin),
    async (req: AuthRequest, res, next) => {
      try {
        const { email, password } = req.body;
        const id = email.toLowerCase();
        const snap = await getDoc(doc(ctx.db, 'teachers', id));
        if (!snap.exists()) return Fail.unauthorized(res, 'Invalid email or password.');

        const data = snap.data();
        if (data.passwordHash !== hashPassword(password)) {
          return Fail.unauthorized(res, 'Invalid email or password.');
        }

        const token = generateToken({ id: data.id, type: 'teacher' });
        await audit(req, 'LOGIN', 'teachers', data.id);
        return ok(res, { token, user: { id: data.id, name: data.name, email: data.email, type: 'teacher' } });
      } catch (e) { next(e); }
    }
  );

  // ─── Student Login ─────────────────────────────────────────────────────────
  router.post(
    '/student/login',
    authLimiter,
    validateBody(z_studentLogin),
    async (req: AuthRequest, res, next) => {
      try {
        const { studentId, passcode } = req.body;
        const snap = await getDoc(doc(ctx.db, 'students', studentId));
        if (!snap.exists()) return Fail.unauthorized(res, 'Invalid Student ID or passcode.');

        const data = snap.data();
        if (data.passcode !== passcode.trim()) {
          return Fail.unauthorized(res, 'Invalid Student ID or passcode.');
        }

        const token = generateToken({ id: data.studentId, type: 'student' });
        await audit(req, 'LOGIN', 'students', data.studentId);
        return ok(res, {
          token,
          user: {
            id: data.studentId, studentId: data.studentId,
            name: data.name, className: data.className,
            teacherId: data.teacherId, type: 'student',
          },
        });
      } catch (e) { next(e); }
    }
  );

  // ─── Restore Session ────────────────────────────────────────────────────────
  router.get('/me', authenticateUser, async (req: AuthRequest, res, next) => {
    try {
      const { id, type } = req.user!;
      if (type === 'teacher') {
        const snap = await getDoc(doc(ctx.db, 'teachers', id));
        if (!snap.exists()) return Fail.notFound(res, 'Teacher profile not found.');
        const d = snap.data();
        return ok(res, { user: { id: d.id, name: d.name, email: d.email, type: 'teacher' } });
      } else {
        const snap = await getDoc(doc(ctx.db, 'students', id));
        if (!snap.exists()) return Fail.notFound(res, 'Student profile not found.');
        const d = snap.data();
        return ok(res, {
          user: {
            id: d.studentId, studentId: d.studentId,
            name: d.name, className: d.className,
            teacherId: d.teacherId, type: 'student',
          },
        });
      }
    } catch (e) { next(e); }
  });

  return router;
}
