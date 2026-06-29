import { Router } from 'express';
import {
  doc, getDoc, setDoc, updateDoc,
  getDocs, collection, query, where,
} from '../../mock-firebase.js';
import type { DbContext } from '../lib/db.js';
import { ok, Fail } from '../lib/response.js';
import { authenticateUser, requireTeacher, type AuthRequest } from '../middleware/auth.js';
import { validateBody, z_payFee } from '../middleware/validate.js';
import { paymentLimiter, readLimiter } from '../middleware/rateLimiter.js';
import { createAuditLogger } from '../middleware/auditLog.js';
import { createNotification } from './notifications.js';
import crypto from 'crypto';

export function paymentsRouter(ctx: DbContext): Router {
  const router = Router();
  const audit = createAuditLogger(ctx);

  // ── POST /api/payments/fees/:feeId/pay ────────────────────────────────────
  router.post(
    '/fees/:feeId/pay',
    authenticateUser, paymentLimiter,
    validateBody(z_payFee),
    async (req: AuthRequest, res, next) => {
      try {
        if (req.user!.type !== 'student') return Fail.forbidden(res, 'Only students can make payments.');

        const { feeId } = req.params;
        const { method, upiTxRef, cardName } = req.body;

        const feeRef = doc(ctx.db, 'fees', feeId);
        const feeSnap = await getDoc(feeRef);
        if (!feeSnap.exists()) return Fail.notFound(res, 'Fee not found.');

        const fee = feeSnap.data();
        if (fee.studentId !== req.user!.id) return Fail.forbidden(res, 'This fee does not belong to you.');
        if (fee.status === 'paid') return Fail.conflict(res, 'This fee has already been paid.');

        // Build transaction record
        const transactionId = method === 'upi' && upiTxRef
          ? `UPI-${upiTxRef}`
          : `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        const txId = `TX-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const paidAt = new Date().toISOString();

        // Get student's teacherId for linking
        const sSnap = await getDoc(doc(ctx.db, 'students', req.user!.id));
        const teacherId = sSnap.exists() ? sSnap.data().teacherId : '';

        // Syllabus/fee description for receipt
        const transaction = {
          id: txId,
          feeId,
          studentId: req.user!.id,
          teacherId,
          amount: fee.amount,
          method,                                   // 'upi' | 'card'
          upiRef: method === 'upi' ? upiTxRef : null,
          cardName: method === 'card' ? cardName || '' : null,
          transactionId,
          status: 'success',
          paidAt,
          description: fee.description,
          createdAt: paidAt,
        };

        // Save transaction to its own collection
        await setDoc(doc(ctx.db, 'payment_transactions', txId), transaction);

        // Update fee status
        const feeUpdate = {
          status: 'paid',
          paidAt,
          transactionId,
          paymentMethod: method === 'upi' ? 'UPI' : 'Card',
          paymentTxId: txId,
        };
        await updateDoc(feeRef, feeUpdate);

        // Notify teacher
        await createNotification(ctx, {
          recipientId: teacherId,
          recipientType: 'teacher',
          type: 'PAYMENT_RECEIVED',
          title: 'Payment Received',
          message: `Student ${req.user!.id} paid ₹${fee.amount} via ${method.toUpperCase()} for "${fee.description}"`,
          metadata: { txId, feeId, transactionId, amount: fee.amount, method },
        });

        await audit(req, 'PAYMENT_SUCCESS', 'payment_transactions', txId, { feeId, method, amount: fee.amount });

        return ok(res, {
          transaction,
          fee: { ...fee, ...feeUpdate },
        });
      } catch (e) { next(e); }
    }
  );

  // ── GET /api/payments/teacher ─────────────────────────────────────────────
  // Full payment ledger for teacher
  router.get(
    '/teacher',
    authenticateUser, requireTeacher, readLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const teacherId = req.user!.id;

        // Get all student IDs for this teacher
        const sSnap = await getDocs(
          query(collection(ctx.db, 'students'), where('teacherId', '==', teacherId))
        );
        const studentMap: Record<string, any> = {};
        sSnap.forEach((d: any) => { studentMap[d.data().studentId] = d.data(); });
        const studentIds = Object.keys(studentMap);

        if (studentIds.length === 0) return ok(res, [], { total: 0 });

        const txSnap = await getDocs(collection(ctx.db, 'payment_transactions'));
        const transactions: any[] = [];
        txSnap.forEach((d: any) => {
          const tx = d.data();
          if (studentIds.includes(tx.studentId)) {
            transactions.push({
              ...tx,
              studentName: studentMap[tx.studentId]?.name || 'Unknown',
            });
          }
        });

        transactions.sort((a, b) => b.paidAt.localeCompare(a.paidAt));

        const summary = {
          total: transactions.length,
          totalCollected: transactions
            .filter(t => t.status === 'success')
            .reduce((s, t) => s + t.amount, 0),
          byMethod: {
            upi: transactions.filter(t => t.method === 'upi').length,
            card: transactions.filter(t => t.method === 'card').length,
          },
        };

        return ok(res, transactions, summary);
      } catch (e) { next(e); }
    }
  );

  // ── GET /api/payments/student ─────────────────────────────────────────────
  // Student's own payment receipt history
  router.get(
    '/student',
    authenticateUser, readLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        if (req.user!.type !== 'student') return Fail.forbidden(res);

        const txSnap = await getDocs(
          query(collection(ctx.db, 'payment_transactions'), where('studentId', '==', req.user!.id))
        );
        const transactions: any[] = [];
        txSnap.forEach((d: any) => transactions.push(d.data()));
        transactions.sort((a, b) => b.paidAt.localeCompare(a.paidAt));

        const summary = {
          total: transactions.length,
          totalPaid: transactions.reduce((s, t) => s + t.amount, 0),
        };

        return ok(res, transactions, summary);
      } catch (e) { next(e); }
    }
  );

  return router;
}
