import { Router } from 'express';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc,
  getDocs, collection, query, where,
} from '../../mock-firebase.js';
import type { DbContext } from '../lib/db.js';
import { ok, created, Fail } from '../lib/response.js';
import { authenticateUser, requireTeacher, type AuthRequest } from '../middleware/auth.js';
import { validateBody, validateQuery, z_createFee, z_updateFee } from '../middleware/validate.js';
import { writeLimiter, readLimiter } from '../middleware/rateLimiter.js';
import { createAuditLogger } from '../middleware/auditLog.js';
import { createNotification } from './notifications.js';
import { z } from 'zod';

export function feesRouter(ctx: DbContext): Router {
  const router = Router();
  const audit = createAuditLogger(ctx);

  const z_feeQuery = z.object({
    status: z.enum(['paid', 'unpaid', 'all']).optional().default('all'),
    studentId: z.string().optional(),
  });

  // ── GET /api/teacher/fees ─────────────────────────────────────────────────
  router.get(
    '/teacher',
    authenticateUser, requireTeacher, readLimiter,
    validateQuery(z_feeQuery),
    async (req: AuthRequest, res, next) => {
      try {
        const { status, studentId } = (req as any).validatedQuery;

        const sSnap = await getDocs(
          query(collection(ctx.db, 'students'), where('teacherId', '==', req.user!.id))
        );
        const studentIds: string[] = [];
        sSnap.forEach((d: any) => studentIds.push(d.id));

        if (studentIds.length === 0) return ok(res, [], { total: 0 });

        const fSnap = await getDocs(collection(ctx.db, 'fees'));
        let fees: any[] = [];
        fSnap.forEach((d: any) => {
          const f = d.data();
          if (studentIds.includes(f.studentId)) fees.push(f);
        });

        if (status !== 'all') fees = fees.filter(f => f.status === status);
        if (studentId) fees = fees.filter(f => f.studentId === studentId);

        fees.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        const summary = {
          total: fees.length,
          totalAmount: fees.reduce((s, f) => s + f.amount, 0),
          paidAmount: fees.filter(f => f.status === 'paid').reduce((s, f) => s + f.amount, 0),
          unpaidAmount: fees.filter(f => f.status === 'unpaid').reduce((s, f) => s + f.amount, 0),
        };

        return ok(res, fees, summary);
      } catch (e) { next(e); }
    }
  );

  // ── POST /api/teacher/fees ─────────────────────────────────────────────────
  router.post(
    '/teacher',
    authenticateUser, requireTeacher, writeLimiter,
    validateBody(z_createFee),
    async (req: AuthRequest, res, next) => {
      try {
        const { studentId, amount, description, dueDate } = req.body;

        const sSnap = await getDoc(doc(ctx.db, 'students', studentId));
        if (!sSnap.exists() || sSnap.data().teacherId !== req.user!.id) {
          return Fail.forbidden(res, 'You do not manage this student.');
        }

        const feeId = `${studentId}_${Date.now()}`;
        const newFee = {
          id: feeId, studentId,
          amount: Number(amount),
          description, dueDate,
          status: 'unpaid',
          createdAt: new Date().toISOString(),
          teacherId: req.user!.id,
        };

        await setDoc(doc(ctx.db, 'fees', feeId), newFee);

        // Notify student
        await createNotification(ctx, {
          recipientId: studentId,
          recipientType: 'student',
          type: 'FEE_ASSIGNED',
          title: 'New Fee Assigned',
          message: `A new fee of ₹${amount} has been assigned: ${description}`,
          metadata: { feeId, amount, dueDate },
        });

        await audit(req, 'CREATE_FEE', 'fees', feeId, { studentId, amount, description });
        return created(res, newFee);
      } catch (e) { next(e); }
    }
  );

  // ── PATCH /api/teacher/fees/:id ───────────────────────────────────────────
  router.patch(
    '/teacher/:feeId',
    authenticateUser, requireTeacher, writeLimiter,
    validateBody(z_updateFee),
    async (req: AuthRequest, res, next) => {
      try {
        const { feeId } = req.params;
        const ref = doc(ctx.db, 'fees', feeId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return Fail.notFound(res, 'Fee not found.');

        const fee = snap.data();
        if (fee.teacherId !== req.user!.id) return Fail.forbidden(res);
        if (fee.status === 'paid') return Fail.badRequest(res, 'Cannot edit a fee that has already been paid.');

        const updates = { ...req.body, updatedAt: new Date().toISOString() };
        if (updates.amount !== undefined) updates.amount = Number(updates.amount);
        await updateDoc(ref, updates);
        await audit(req, 'UPDATE_FEE', 'fees', feeId, updates);
        return ok(res, { ...fee, ...updates });
      } catch (e) { next(e); }
    }
  );

  // ── DELETE /api/teacher/fees/:id ─────────────────────────────────────────
  router.delete(
    '/teacher/:feeId',
    authenticateUser, requireTeacher, writeLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const { feeId } = req.params;
        const ref = doc(ctx.db, 'fees', feeId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return Fail.notFound(res, 'Fee not found.');

        const fee = snap.data();
        const sSnap = await getDoc(doc(ctx.db, 'students', fee.studentId));
        if (!sSnap.exists() || sSnap.data().teacherId !== req.user!.id) {
          return Fail.forbidden(res);
        }

        await deleteDoc(ref);

        // Also delete associated transactions
        const tSnap = await getDocs(
          query(collection(ctx.db, 'payment_transactions'), where('feeId', '==', feeId))
        );
        await Promise.all(tSnap.docs?.map((d: any) => deleteDoc(doc(ctx.db, 'payment_transactions', d.id))) || []);

        await audit(req, 'DELETE_FEE', 'fees', feeId);
        return ok(res, { message: 'Fee and associated transactions deleted.' });
      } catch (e) { next(e); }
    }
  );

  // ── GET /api/student/fees ─────────────────────────────────────────────────
  router.get(
    '/student',
    authenticateUser, readLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        if (req.user!.type !== 'student') return Fail.forbidden(res);

        const fSnap = await getDocs(
          query(collection(ctx.db, 'fees'), where('studentId', '==', req.user!.id))
        );
        const fees: any[] = [];
        fSnap.forEach((d: any) => fees.push(d.data()));
        fees.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        const summary = {
          total: fees.length,
          totalAmount: fees.reduce((s, f) => s + f.amount, 0),
          paidAmount: fees.filter(f => f.status === 'paid').reduce((s, f) => s + f.amount, 0),
          unpaidAmount: fees.filter(f => f.status === 'unpaid').reduce((s, f) => s + f.amount, 0),
          unpaidCount: fees.filter(f => f.status === 'unpaid').length,
        };

        return ok(res, fees, summary);
      } catch (e) { next(e); }
    }
  );

  return router;
}
