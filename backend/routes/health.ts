import { Router } from 'express';
import { getDocs, collection } from '../../mock-firebase.js';
import type { DbContext } from '../lib/db.js';
import { ok } from '../lib/response.js';

const startedAt = Date.now();
const requestCounts: Record<string, number> = {};

export function requestCountMiddleware(req: any, _res: any, next: any): void {
  const key = `${req.method}:${req.path}`;
  requestCounts[key] = (requestCounts[key] || 0) + 1;
  next();
}

export function healthRouter(ctx: DbContext): Router {
  const router = Router();

  // ── GET /api/health ───────────────────────────────────────────────────────
  router.get('/health', async (_req, res) => {
    ok(res, {
      status: 'ok',
      version: '2.0.0',
      uptime: Math.round((Date.now() - startedAt) / 1000),
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
    });
  });

  // ── GET /api/metrics ──────────────────────────────────────────────────────
  router.get('/metrics', async (_req, res) => {
    try {
      const [teachers, students, syllabus, progress, fees, transactions, notifications, auditLog] =
        await Promise.all([
          getDocs(collection(ctx.db, 'teachers')).then((s: any) => s.size ?? 0),
          getDocs(collection(ctx.db, 'students')).then((s: any) => s.size ?? 0),
          getDocs(collection(ctx.db, 'syllabus')).then((s: any) => s.size ?? 0),
          getDocs(collection(ctx.db, 'progress')).then((s: any) => s.size ?? 0),
          getDocs(collection(ctx.db, 'fees')).then((s: any) => s.size ?? 0),
          getDocs(collection(ctx.db, 'payment_transactions')).then((s: any) => s.size ?? 0),
          getDocs(collection(ctx.db, 'notifications')).then((s: any) => s.size ?? 0),
          getDocs(collection(ctx.db, 'audit_log')).then((s: any) => s.size ?? 0),
        ]);

      ok(res, {
        uptime: Math.round((Date.now() - startedAt) / 1000),
        database: {
          teachers, students, syllabus, progress,
          fees, payment_transactions: transactions,
          notifications, audit_log: auditLog,
        },
        requestCounts,
        memoryMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      });
    } catch (e) {
      ok(res, { status: 'degraded', error: String(e) });
    }
  });

  return router;
}
