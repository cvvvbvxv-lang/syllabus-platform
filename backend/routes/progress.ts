import { Router } from 'express';
import {
  doc, getDoc, setDoc, updateDoc,
  getDocs, collection, query, where,
} from '../../mock-firebase.js';
import type { DbContext } from '../lib/db.js';
import { ok, Fail } from '../lib/response.js';
import { authenticateUser, requireTeacher, requireStudent, type AuthRequest } from '../middleware/auth.js';
import { validateBody, z_updateProgress, z_updateGrade } from '../middleware/validate.js';
import { writeLimiter, readLimiter } from '../middleware/rateLimiter.js';
import { createAuditLogger } from '../middleware/auditLog.js';
import { createNotification } from './notifications.js';

export function progressRouter(ctx: DbContext): Router {
  const router = Router();
  const audit = createAuditLogger(ctx);

  // ── GET /api/progress ─────────────────────────────────────────────────────
  router.get(
    '/',
    authenticateUser, readLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        if (req.user!.type === 'student') {
          const q = query(collection(ctx.db, 'progress'), where('studentId', '==', req.user!.id));
          const snap = await getDocs(q);
          const list: any[] = [];
          snap.forEach((d: any) => list.push(d.data()));
          return ok(res, list, { total: list.length });
        }

        // Teacher: fetch all students, then all progress for those students
        const sSnap = await getDocs(
          query(collection(ctx.db, 'students'), where('teacherId', '==', req.user!.id))
        );
        const studentIds: string[] = [];
        sSnap.forEach((d: any) => studentIds.push(d.data().studentId));

        if (studentIds.length === 0) return ok(res, []);

        const allProgress = await getDocs(collection(ctx.db, 'progress'));
        const list: any[] = [];
        allProgress.forEach((d: any) => {
          if (studentIds.includes(d.data().studentId)) list.push(d.data());
        });

        return ok(res, list, { total: list.length });
      } catch (e) { next(e); }
    }
  );

  // ── POST /api/student/progress ────────────────────────────────────────────
  router.post(
    '/student',
    authenticateUser, requireStudent, writeLimiter,
    validateBody(z_updateProgress),
    async (req: AuthRequest, res, next) => {
      try {
        const { syllabusId, status } = req.body;
        const progressId = `${req.user!.id}_${syllabusId}`;
        const ref = doc(ctx.db, 'progress', progressId);
        const snap = await getDoc(ref);

        const now = new Date().toISOString();
        let progressDoc: any;
        if (snap.exists()) {
          progressDoc = { ...snap.data(), status, updatedAt: now };
          await updateDoc(ref, { status, updatedAt: now });
        } else {
          progressDoc = {
            id: progressId, studentId: req.user!.id,
            syllabusId, status, grade: '', feedback: '', updatedAt: now,
          };
          await setDoc(ref, progressDoc);
        }

        await audit(req, 'UPDATE_PROGRESS', 'progress', progressId, { status });
        return ok(res, progressDoc);
      } catch (e) { next(e); }
    }
  );

  // ── POST /api/teacher/grades ──────────────────────────────────────────────
  router.post(
    '/grades',
    authenticateUser, requireTeacher, writeLimiter,
    validateBody(z_updateGrade),
    async (req: AuthRequest, res, next) => {
      try {
        const { studentId, syllabusId, grade, feedback } = req.body;

        // Verify teacher manages this student
        const sSnap = await getDoc(doc(ctx.db, 'students', studentId));
        if (!sSnap.exists() || sSnap.data().teacherId !== req.user!.id) {
          return Fail.forbidden(res, 'You do not manage this student.');
        }

        const progressId = `${studentId}_${syllabusId}`;
        const ref = doc(ctx.db, 'progress', progressId);
        const snap = await getDoc(ref);
        const now = new Date().toISOString();

        const updateData = { grade: grade || '', feedback: feedback || '', updatedAt: now };
        let progressDoc: any;

        if (snap.exists()) {
          progressDoc = { ...snap.data(), ...updateData };
          await updateDoc(ref, updateData);
        } else {
          progressDoc = {
            id: progressId, studentId, syllabusId,
            status: 'not_started', ...updateData,
          };
          await setDoc(ref, progressDoc);
        }

        // Notify student that a grade was posted
        await createNotification(ctx, {
          recipientId: studentId,
          recipientType: 'student',
          type: 'GRADE_POSTED',
          title: 'Grade Posted',
          message: `Your teacher posted a grade${grade ? ` (${grade})` : ''} for a syllabus item.`,
          metadata: { syllabusId, grade, feedback },
        });

        await audit(req, 'POST_GRADE', 'progress', progressId, { grade, feedback });
        return ok(res, progressDoc);
      } catch (e) { next(e); }
    }
  );

  // ── GET /api/teacher/analytics ────────────────────────────────────────────
  router.get(
    '/analytics',
    authenticateUser, requireTeacher, readLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const teacherId = req.user!.id;

        // Get all students
        const sSnap = await getDocs(
          query(collection(ctx.db, 'students'), where('teacherId', '==', teacherId))
        );
        const students: any[] = [];
        sSnap.forEach((d: any) => students.push(d.data()));
        const studentIds = students.map(s => s.studentId);

        // Get all syllabus items
        const sylSnap = await getDocs(
          query(collection(ctx.db, 'syllabus'), where('teacherId', '==', teacherId))
        );
        const syllabusItems: any[] = [];
        sylSnap.forEach((d: any) => syllabusItems.push(d.data()));

        // Get all progress
        const allProgress = await getDocs(collection(ctx.db, 'progress'));
        const progressList: any[] = [];
        allProgress.forEach((d: any) => {
          if (studentIds.includes(d.data().studentId)) progressList.push(d.data());
        });

        // Get all fees
        const feesSnap = await getDocs(collection(ctx.db, 'fees'));
        const allFees: any[] = [];
        feesSnap.forEach((d: any) => {
          if (studentIds.includes(d.data().studentId)) allFees.push(d.data());
        });

        const totalFees = allFees.reduce((s, f) => s + f.amount, 0);
        const paidFees = allFees.filter(f => f.status === 'paid').reduce((s, f) => s + f.amount, 0);
        const unpaidFees = totalFees - paidFees;

        const totalProgress = progressList.length;
        const completed = progressList.filter(p => p.status === 'completed').length;
        const inProgress = progressList.filter(p => p.status === 'in_progress').length;
        const completionPct = totalProgress > 0
          ? Math.round((completed / totalProgress) * 100) : 0;

        // Per-student summary
        const perStudent = students.map(s => {
          const sp = progressList.filter(p => p.studentId === s.studentId);
          const sf = allFees.filter(f => f.studentId === s.studentId);
          return {
            studentId: s.studentId,
            name: s.name,
            className: s.className,
            progress: {
              total: sp.length,
              completed: sp.filter(p => p.status === 'completed').length,
              inProgress: sp.filter(p => p.status === 'in_progress').length,
            },
            fees: {
              total: sf.reduce((acc, f) => acc + f.amount, 0),
              paid: sf.filter(f => f.status === 'paid').reduce((acc, f) => acc + f.amount, 0),
              unpaidCount: sf.filter(f => f.status === 'unpaid').length,
            },
          };
        });

        return ok(res, {
          overview: {
            totalStudents: students.length,
            totalSyllabusItems: syllabusItems.length,
            completionPercent: completionPct,
            completed, inProgress,
          },
          fees: {
            totalAssigned: totalFees,
            totalCollected: paidFees,
            totalPending: unpaidFees,
            collectionRate: totalFees > 0 ? Math.round((paidFees / totalFees) * 100) : 0,
          },
          perStudent,
        });
      } catch (e) { next(e); }
    }
  );

  return router;
}
