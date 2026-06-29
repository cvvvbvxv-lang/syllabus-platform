import type { Request, Response, NextFunction } from 'express';
import type { AuthRequest } from './auth.js';
import type { DbContext } from '../lib/db.js';
import {
  doc,
  setDoc,
} from '../../mock-firebase.js';

export interface AuditEntry {
  id: string;
  actor: string;
  actorType: 'teacher' | 'student' | 'system';
  action: string;         // e.g. "CREATE_FEE", "DELETE_STUDENT"
  resource: string;       // collection name
  resourceId: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
  ip: string;
}

/**
 * Factory — returns an async function you can call inside route handlers to
 * record a mutation to the `audit_log` Firestore collection.
 */
export function createAuditLogger(ctx: DbContext) {
  return async function log(
    req: AuthRequest,
    action: string,
    resource: string,
    resourceId: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    try {
      const id = `AUDIT-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim()
        || req.socket?.remoteAddress
        || 'unknown';

      const entry: AuditEntry = {
        id,
        actor: req.user?.id || 'anonymous',
        actorType: req.user?.type || 'system',
        action,
        resource,
        resourceId,
        timestamp: new Date().toISOString(),
        ip,
        ...(metadata ? { metadata } : {}),
      };

      await setDoc(doc(ctx.db, 'audit_log', id), entry);
    } catch (e) {
      // Audit logging should never crash the main request
      console.warn('[AUDIT] Failed to write audit log entry:', e);
    }
  };
}

/**
 * Express middleware that logs every incoming request (method + path) to console.
 * This is a lightweight request logger — full mutations are logged by createAuditLogger.
 */
export function requestLogger(req: Request, _res: Response, next: NextFunction): void {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${req.method} ${req.path}`);
  next();
}
