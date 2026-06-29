/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * THIK CodeAcademy — Advanced Backend Server v2.0
 * ────────────────────────────────────────────────
 * Architecture: Modular Express.js with Zod validation, rate limiting,
 * audit logging, payment transactions, notifications, and analytics.
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import {
  initializeApp,
  getFirestore,
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  doc,
  getDoc,
  setDoc,
} from './mock-firebase.js';
import { createServer as createViteServer } from 'vite';

// ─── Route Modules ────────────────────────────────────────────────────────────
import { authRouter }          from './backend/routes/auth.js';
import { studentsRouter }      from './backend/routes/students.js';
import { syllabusRouter }      from './backend/routes/syllabus.js';
import { progressRouter }      from './backend/routes/progress.js';
import { feesRouter }          from './backend/routes/fees.js';
import { paymentsRouter }      from './backend/routes/payments.js';
import { notificationsRouter } from './backend/routes/notifications.js';
import { healthRouter, requestCountMiddleware } from './backend/routes/health.js';

// ─── Shared Middleware ────────────────────────────────────────────────────────
import { errorHandler }  from './backend/middleware/errorHandler.js';
import { requestLogger } from './backend/middleware/auditLog.js';
import { rateLimiter }   from './backend/middleware/rateLimiter.js';
import { hashPassword }  from './backend/lib/crypto.js';

// ─── Bootstrap ────────────────────────────────────────────────────────────────
async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  // ── Core Middleware ──────────────────────────────────────────────────────
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));
  app.use(requestLogger);
  app.use(requestCountMiddleware);

  // Global rate limiter — safety net (300 req/min per IP overall)
  app.use('/api', rateLimiter(300, 60_000));

  // Security headers (manual lightweight version — no extra dep)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ── Firebase / DB Init ──────────────────────────────────────────────────
  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    console.error('❌  Missing firebase-applet-config.json — please run the Firebase setup first.');
    process.exit(1);
  }

  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  const firebaseApp = initializeApp(firebaseConfig);
  const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  const auth = getAuth(firebaseApp);
  const ctx = { db, auth };

  // System auth for security rules
  const systemEmail    = 'system@syllabusplatform.local';
  const systemPassword = 'SuperSecureSystemPassword123!';
  try {
    await signInWithEmailAndPassword(auth, systemEmail, systemPassword);
    console.log('✅  System account authenticated.');
  } catch (err: any) {
    if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential' || err.code === 'auth/invalid-email') {
      await createUserWithEmailAndPassword(auth, systemEmail, systemPassword);
      console.log('✅  System account created and authenticated.');
    } else {
      console.error('⚠️   System authentication warning:', err.message);
    }
  }

  // ── Data Seeding ─────────────────────────────────────────────────────────
  await seedDefaultData(db);

  // ── Mount Route Modules ──────────────────────────────────────────────────
  // Health & Metrics (no auth required)
  app.use('/api', healthRouter(ctx));

  // Auth routes: /api/auth/teacher/login, /api/auth/student/login, /api/auth/me
  app.use('/api/auth', authRouter(ctx));

  // Teacher — student management: /api/teacher/students[/:id[/photo]]
  app.use('/api/teacher/students', studentsRouter(ctx));

  // Syllabus — shared GET + teacher write: /api/syllabus and /api/teacher/syllabus
  const syllabusHandler = syllabusRouter(ctx);
  app.use('/api/syllabus', syllabusHandler);
  app.use('/api/teacher/syllabus', syllabusHandler);

  // Progress — split mounts:
  //   GET  /api/progress                  → student own / teacher all
  //   POST /api/student/progress          → student updates status
  //   POST /api/teacher/grades            → teacher grades
  //   GET  /api/teacher/analytics         → teacher analytics
  const progressHandler = progressRouter(ctx);
  app.use('/api/progress', progressHandler);
  app.use('/api/student/progress', progressHandler);
  app.use('/api/teacher/grades', progressHandler);
  app.use('/api/teacher/analytics', progressHandler);

  // Fees — split teacher + student:
  //   GET/POST /api/teacher/fees[/:id]    → teacher CRUD
  //   GET /api/student/fees               → student own list
  const feesHandler = feesRouter(ctx);
  app.use('/api/teacher/fees', feesHandler);
  app.use('/api/student/fees', feesHandler);

  // Payments — dedicated transaction ledger:
  //   POST /api/payments/fees/:feeId/pay  → student pays
  //   GET  /api/payments/teacher          → teacher ledger
  //   GET  /api/payments/student          → student receipts
  app.use('/api/payments', paymentsRouter(ctx));

  // Notifications: /api/notifications[/:id/read], /api/notifications/mark-all-read
  app.use('/api/notifications', notificationsRouter(ctx));

  // ── Global Error Handler (must be LAST) ──────────────────────────────────
  app.use(errorHandler);

  // ── Vite / Static ────────────────────────────────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀  THIK CodeAcademy Backend v2.0`);
    console.log(`   ┌──────────────────────────────────┐`);
    console.log(`   │  Server : http://localhost:${PORT}  │`);
    console.log(`   │  Health : /api/health             │`);
    console.log(`   │  Metrics: /api/metrics            │`);
    console.log(`   └──────────────────────────────────┘`);
    console.log(`   Rate limits: auth=10/min, write=60/min, read=120/min\n`);
  });
}

// ─── Default Data Seed ────────────────────────────────────────────────────────
async function seedDefaultData(db: any) {
  try {
    const defaultTeacherEmail = 'teacher@school.edu';
    const teacherRef = doc(db, 'teachers', defaultTeacherEmail);
    const teacherSnap = await getDoc(teacherRef);

    if (!teacherSnap.exists()) {
      console.log('🌱  Seeding default educator account...');
      await setDoc(teacherRef, {
        id: defaultTeacherEmail,
        name: 'Dr. Sarah Mitchell',
        email: defaultTeacherEmail,
        passwordHash: hashPassword('password123'),
        createdAt: new Date().toISOString(),
      });

      const syllabusItems = [
        {
          id: 'unit1', subject: 'Computer Science',
          title: 'Unit 1: Introduction to Logic & Boolean Algebra',
          description: 'Learn about logic gates, truth tables, boolean simplification, and digital circuits.',
          resources: 'Read chapters 1 and 2 of the digital design textbook.',
          teacherId: defaultTeacherEmail, createdAt: new Date().toISOString(),
        },
        {
          id: 'unit2', subject: 'Computer Science',
          title: 'Unit 2: Data Structures & Algorithms',
          description: 'Fundamentals of arrays, linked lists, stacks, queues, trees, sorting, and big-O analysis.',
          resources: 'Practice problems on LeetCode; read lecture slides on recursion.',
          teacherId: defaultTeacherEmail, createdAt: new Date().toISOString(),
        },
        {
          id: 'unit3', subject: 'Computer Science',
          title: 'Unit 3: Relational Databases & SQL',
          description: 'Structured query language, table schemas, relationships, indexes, and transaction states.',
          resources: 'Database systems guide; execute practice schemas on the integrated playground.',
          teacherId: defaultTeacherEmail, createdAt: new Date().toISOString(),
        },
      ];

      for (const item of syllabusItems) {
        await setDoc(doc(db, 'syllabus', item.id), item);
      }
      console.log('✅  Default data seed complete.');
    }
  } catch (e) {
    console.error('⚠️   Seed error (non-fatal):', e);
  }
}

startServer().catch(err => {
  console.error('❌  Fatal startup error:', err);
  process.exit(1);
});
