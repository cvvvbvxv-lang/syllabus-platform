import { Router } from 'express';
import {
  doc, getDoc, setDoc, updateDoc,
  getDocs, collection, query, where,
} from '../../mock-firebase.js';
import type { DbContext } from '../lib/db.js';
import { ok, Fail } from '../lib/response.js';
import { authenticateUser, type AuthRequest } from '../middleware/auth.js';
import { readLimiter, writeLimiter } from '../middleware/rateLimiter.js';

export interface NotificationInput {
  recipientId: string;
  recipientType: 'teacher' | 'student';
  type: 'FEE_ASSIGNED' | 'FEE_OVERDUE' | 'PAYMENT_RECEIVED' | 'GRADE_POSTED' | 'SYSTEM';
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

/**
 * Utility used by other route modules to create a notification.
 */
export async function createNotification(
  ctx: DbContext,
  input: NotificationInput
): Promise<void> {
  try {
    const id = `NOTIF-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(ctx.db, 'notifications', id), {
      id,
      ...input,
      read: false,
      createdAt: new Date().toISOString(),
    });
  } catch (e) {
    console.warn('[NOTIFICATIONS] Failed to create notification:', e);
  }
}

export function notificationsRouter(ctx: DbContext): Router {
  const router = Router();

  // ── GET /api/notifications ────────────────────────────────────────────────
  router.get(
    '/',
    authenticateUser, readLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const { id, type } = req.user!;
        const onlyUnread = req.query.unread === 'true';

        const q = query(
          collection(ctx.db, 'notifications'),
          where('recipientId', '==', id),
          where('recipientType', '==', type)
        );
        const snap = await getDocs(q);
        let notifications: any[] = [];
        snap.forEach((d: any) => notifications.push(d.data()));

        if (onlyUnread) {
          notifications = notifications.filter(n => !n.read);
        }

        notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        return ok(res, notifications, {
          total: notifications.length,
          unread: notifications.filter(n => !n.read).length,
        });
      } catch (e) { next(e); }
    }
  );

  // ── PATCH /api/notifications/:id/read ─────────────────────────────────────
  router.patch(
    '/:notifId/read',
    authenticateUser, writeLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const { notifId } = req.params;
        const ref = doc(ctx.db, 'notifications', notifId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return Fail.notFound(res, 'Notification not found.');
        if (snap.data().recipientId !== req.user!.id) return Fail.forbidden(res);

        await updateDoc(ref, { read: true, readAt: new Date().toISOString() });
        return ok(res, { ...snap.data(), read: true });
      } catch (e) { next(e); }
    }
  );

  // ── DELETE /api/notifications/:id ─────────────────────────────────────────
  router.delete(
    '/:notifId',
    authenticateUser, writeLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const { notifId } = req.params;
        const ref = doc(ctx.db, 'notifications', notifId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return Fail.notFound(res, 'Notification not found.');
        if (snap.data().recipientId !== req.user!.id) return Fail.forbidden(res);

        // Mark deleted rather than hard-deleting to preserve audit history
        await updateDoc(ref, { deleted: true, deletedAt: new Date().toISOString() });
        return ok(res, { message: 'Notification dismissed.' });
      } catch (e) { next(e); }
    }
  );

  // ── POST /api/notifications/mark-all-read ────────────────────────────────
  router.post(
    '/mark-all-read',
    authenticateUser, writeLimiter,
    async (req: AuthRequest, res, next) => {
      try {
        const { id, type } = req.user!;
        const q = query(
          collection(ctx.db, 'notifications'),
          where('recipientId', '==', id),
          where('recipientType', '==', type)
        );
        const snap = await getDocs(q);
        const now = new Date().toISOString();
        const updates: Promise<void>[] = [];
        snap.forEach((d: any) => {
          if (!d.data().read) {
            updates.push(updateDoc(doc(ctx.db, 'notifications', d.id), { read: true, readAt: now }));
          }
        });
        await Promise.all(updates);
        return ok(res, { marked: updates.length });
      } catch (e) { next(e); }
    }
  );

  return router;
}
