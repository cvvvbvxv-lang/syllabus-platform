/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Teacher {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Student {
  id: string;
  studentId: string;
  name: string;
  passcode: string;
  className: string;
  teacherId: string;
  createdAt: string;
  photo?: string;
}

export interface Syllabus {
  id: string;
  subject: string;
  title: string;
  description: string;
  resources: string;
  teacherId: string;
  createdAt: string;
}

export interface Progress {
  id: string;
  studentId: string;
  syllabusId: string;
  status: 'not_started' | 'in_progress' | 'completed';
  grade?: string;
  feedback?: string;
  updatedAt: string;
}

export interface AuthState {
  userType: 'teacher' | 'student' | null;
  teacher: Teacher | null;
  student: Student | null;
  token: string | null;
}

export interface Fee {
  id: string;
  studentId: string;
  teacherId?: string;
  amount: number;
  description: string;
  dueDate: string;
  status: 'unpaid' | 'paid';
  paidAt?: string;
  transactionId?: string;
  paymentMethod?: 'UPI' | 'Card';
  paymentTxId?: string;
  createdAt: string;
  updatedAt?: string;
}

// ─── Advanced Backend Types ────────────────────────────────────────────────

export interface PaymentTransaction {
  id: string;
  feeId: string;
  studentId: string;
  teacherId: string;
  amount: number;
  method: 'upi' | 'card';
  upiRef?: string | null;
  cardName?: string | null;
  transactionId: string;
  status: 'success' | 'failed';
  paidAt: string;
  description: string;
  createdAt: string;
  studentName?: string;
}

export interface Notification {
  id: string;
  recipientId: string;
  recipientType: 'teacher' | 'student';
  type: 'FEE_ASSIGNED' | 'FEE_OVERDUE' | 'PAYMENT_RECEIVED' | 'GRADE_POSTED' | 'SYSTEM';
  title: string;
  message: string;
  read: boolean;
  readAt?: string;
  deleted?: boolean;
  deletedAt?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  actorType: 'teacher' | 'student' | 'system';
  action: string;
  resource: string;
  resourceId: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
  ip: string;
}

export interface AnalyticsSummary {
  overview: {
    totalStudents: number;
    totalSyllabusItems: number;
    completionPercent: number;
    completed: number;
    inProgress: number;
  };
  fees: {
    totalAssigned: number;
    totalCollected: number;
    totalPending: number;
    collectionRate: number;
  };
  perStudent: Array<{
    studentId: string;
    name: string;
    className: string;
    progress: { total: number; completed: number; inProgress: number };
    fees: { total: number; paid: number; unpaidCount: number };
  }>;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
  meta?: {
    total?: number;
    page?: number;
    pageSize?: number;
    [key: string]: unknown;
  };
}
