import { Router } from 'express';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc,
  getDocs, collection, query, where,
} from '../../mock-firebase.js';
import type { DbContext } from '../lib/db.js';
import { ok, created, Fail } from '../lib/response.js';
import { authenticateUser, requireTeacher, type AuthRequest } from '../middleware/auth.js';
import {
  validateBody, z_createStudent, z_updateStudent,
} from '../middleware/validate.js';
import { writeLimiter, readLimiter } from '../middleware/rateLimiter.js';
import { createAuditLogger } from '../middleware/auditLog.js';
import { z } from 'zod';

export function studentsRouter(ctx: DbContext): Router {
  const router = Router();
  const audit = createAuditLogger(ctx);

  // ── GET /api/teacher/students ──────────────────────────────────────────────
  router.get(
    '/',
    authenticateUser, requireTeacher, readLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const search = (req.query.search as string || '').toLowerCase();
        const q = query(collection(ctx.db, 'students'), where('teacherId', '==', req.user!.id));
        const snap = await getDocs(q);
        let students: any[] = [];
        snap.forEach((d: any) => students.push(d.data()));

        if (search) {
          students = students.filter(
            s => s.name.toLowerCase().includes(search) ||
                 s.studentId.toLowerCase().includes(search) ||
                 s.className.toLowerCase().includes(search)
          );
        }

        return ok(res, students, { total: students.length });
      } catch (e) { next(e); }
    }
  );

  // ── POST /api/teacher/students ─────────────────────────────────────────────
  router.post(
    '/',
    authenticateUser, requireTeacher, writeLimiter,
    validateBody(z_createStudent),
    async (req: AuthRequest, res, next) => {
      try {
        const { studentId, name, passcode, className } = req.body;
        const ref = doc(ctx.db, 'students', studentId);
        const snap = await getDoc(ref);
        if (snap.exists()) return Fail.conflict(res, `Student ID "${studentId}" is already taken.`);

        const newStudent = {
          id: studentId, studentId, name, passcode,
          className, teacherId: req.user!.id,
          createdAt: new Date().toISOString(),
        };
        await setDoc(ref, newStudent);
        await audit(req, 'CREATE_STUDENT', 'students', studentId, { name, className });
        return created(res, newStudent);
      } catch (e) { next(e); }
    }
  );

  // ── PATCH /api/teacher/students/:id ───────────────────────────────────────
  router.patch(
    '/:studentId',
    authenticateUser, requireTeacher, writeLimiter,
    validateBody(z_updateStudent),
    async (req: AuthRequest, res, next) => {
      try {
        const { studentId } = req.params;
        const ref = doc(ctx.db, 'students', studentId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return Fail.notFound(res, 'Student not found.');
        if (snap.data().teacherId !== req.user!.id) return Fail.forbidden(res, 'You do not manage this student.');

        const updates = { ...req.body, updatedAt: new Date().toISOString() };
        await updateDoc(ref, updates);
        await audit(req, 'UPDATE_STUDENT', 'students', studentId, updates);
        return ok(res, { ...snap.data(), ...updates });
      } catch (e) { next(e); }
    }
  );

  // ── DELETE /api/teacher/students/:id ─────────────────────────────────────
  router.delete(
    '/:studentId',
    authenticateUser, requireTeacher, writeLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const { studentId } = req.params;
        const ref = doc(ctx.db, 'students', studentId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return Fail.notFound(res, 'Student not found.');
        if (snap.data().teacherId !== req.user!.id) return Fail.forbidden(res, 'You do not manage this student.');

        await deleteDoc(ref);

        // Cascade: delete progress
        const pSnap = await getDocs(query(collection(ctx.db, 'progress'), where('studentId', '==', studentId)));
        await Promise.all(pSnap.docs?.map((d: any) => deleteDoc(doc(ctx.db, 'progress', d.id))) || []);

        // Cascade: delete fees
        const fSnap = await getDocs(query(collection(ctx.db, 'fees'), where('studentId', '==', studentId)));
        await Promise.all(fSnap.docs?.map((d: any) => deleteDoc(doc(ctx.db, 'fees', d.id))) || []);

        // Cascade: delete payment_transactions
        const tSnap = await getDocs(query(collection(ctx.db, 'payment_transactions'), where('studentId', '==', studentId)));
        await Promise.all(tSnap.docs?.map((d: any) => deleteDoc(doc(ctx.db, 'payment_transactions', d.id))) || []);

        // Cascade: delete notifications
        const nSnap = await getDocs(query(collection(ctx.db, 'notifications'), where('recipientId', '==', studentId)));
        await Promise.all(nSnap.docs?.map((d: any) => deleteDoc(doc(ctx.db, 'notifications', d.id))) || []);

        await audit(req, 'DELETE_STUDENT', 'students', studentId);
        return ok(res, { message: `Student ${studentId} and all associated records deleted.` });
      } catch (e) { next(e); }
    }
  );

  // ── POST /api/teacher/students/:id/photo ─────────────────────────────────
  router.post(
    '/:studentId/photo',
    authenticateUser, requireTeacher, writeLimiter,
    validateBody(z.object({ photo: z.string().min(1, 'Photo data required') })),
    async (req: AuthRequest, res, next) => {
      try {
        const { studentId } = req.params;
        const { photo } = req.body;
        const ref = doc(ctx.db, 'students', studentId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return Fail.notFound(res, 'Student not found.');
        if (snap.data().teacherId !== req.user!.id) return Fail.forbidden(res);

        await updateDoc(ref, { photo });
        await audit(req, 'UPDATE_STUDENT_PHOTO', 'students', studentId);
        return ok(res, { studentId, photo });
      } catch (e) { next(e); }
    }
  );

  return router;
}
