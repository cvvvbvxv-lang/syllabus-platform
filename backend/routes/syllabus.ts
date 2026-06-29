import { Router } from 'express';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc,
  getDocs, collection, query, where,
} from '../../mock-firebase.js';
import type { DbContext } from '../lib/db.js';
import { ok, created, Fail } from '../lib/response.js';
import { authenticateUser, requireTeacher, type AuthRequest } from '../middleware/auth.js';
import {
  validateBody, z_createSyllabus, z_updateSyllabus,
} from '../middleware/validate.js';
import { writeLimiter, readLimiter } from '../middleware/rateLimiter.js';
import { createAuditLogger } from '../middleware/auditLog.js';
import crypto from 'crypto';

export function syllabusRouter(ctx: DbContext): Router {
  const router = Router();
  const audit = createAuditLogger(ctx);

  // ── GET /api/syllabus ──────────────────────────────────────────────────────
  // Both teacher & student can call this; result scoped by role
  router.get(
    '/',
    authenticateUser, readLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        let teacherId: string;
        if (req.user!.type === 'teacher') {
          teacherId = req.user!.id;
        } else {
          const sSnap = await getDoc(doc(ctx.db, 'students', req.user!.id));
          if (!sSnap.exists()) return Fail.notFound(res, 'Student not found.');
          teacherId = sSnap.data().teacherId;
        }

        const q = query(collection(ctx.db, 'syllabus'), where('teacherId', '==', teacherId));
        const snap = await getDocs(q);
        const items: any[] = [];
        snap.forEach((d: any) => items.push(d.data()));
        items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

        return ok(res, items, { total: items.length });
      } catch (e) { next(e); }
    }
  );

  // ── POST /api/teacher/syllabus ─────────────────────────────────────────────
  router.post(
    '/',
    authenticateUser, requireTeacher, writeLimiter,
    validateBody(z_createSyllabus),
    async (req: AuthRequest, res, next) => {
      try {
        const { subject, title, description, resources } = req.body;
        const id = 'SYLL_' + crypto.randomUUID().slice(0, 8).toUpperCase();
        const newItem = {
          id, subject, title, description,
          resources: resources || '',
          teacherId: req.user!.id,
          createdAt: new Date().toISOString(),
        };
        await setDoc(doc(ctx.db, 'syllabus', id), newItem);
        await audit(req, 'CREATE_SYLLABUS', 'syllabus', id, { title, subject });
        return created(res, newItem);
      } catch (e) { next(e); }
    }
  );

  // ── PATCH /api/teacher/syllabus/:id ───────────────────────────────────────
  router.patch(
    '/:syllabusId',
    authenticateUser, requireTeacher, writeLimiter,
    validateBody(z_updateSyllabus),
    async (req: AuthRequest, res, next) => {
      try {
        const { syllabusId } = req.params;
        const ref = doc(ctx.db, 'syllabus', syllabusId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return Fail.notFound(res, 'Syllabus item not found.');
        if (snap.data().teacherId !== req.user!.id) return Fail.forbidden(res);

        const updates = { ...req.body, updatedAt: new Date().toISOString() };
        await updateDoc(ref, updates);
        await audit(req, 'UPDATE_SYLLABUS', 'syllabus', syllabusId, updates);
        return ok(res, { ...snap.data(), ...updates });
      } catch (e) { next(e); }
    }
  );

  // ── DELETE /api/teacher/syllabus/:id ─────────────────────────────────────
  router.delete(
    '/:syllabusId',
    authenticateUser, requireTeacher, writeLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const { syllabusId } = req.params;
        const ref = doc(ctx.db, 'syllabus', syllabusId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return Fail.notFound(res, 'Syllabus item not found.');
        if (snap.data().teacherId !== req.user!.id) return Fail.forbidden(res);

        await deleteDoc(ref);

        // Cascade: delete progress entries
        const pSnap = await getDocs(
          query(collection(ctx.db, 'progress'), where('syllabusId', '==', syllabusId))
        );
        await Promise.all(pSnap.docs?.map((d: any) => deleteDoc(doc(ctx.db, 'progress', d.id))) || []);

        await audit(req, 'DELETE_SYLLABUS', 'syllabus', syllabusId);
        return ok(res, { message: 'Syllabus item and associated progress deleted.' });
      } catch (e) { next(e); }
    }
  );

  return router;
}
