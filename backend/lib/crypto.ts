import crypto from 'crypto';

const SECRET_KEY = process.env.SESSION_SECRET || 'school-syllabus-platform-secret-key-123456';

export interface TokenPayload {
  id: string;
  type: 'teacher' | 'student';
  iat: number; // issued at (ms)
}

export function hashPassword(password: string): string {
  return crypto.createHmac('sha256', SECRET_KEY).update(password).digest('hex');
}

export function generateToken(payload: Omit<TokenPayload, 'iat'>): string {
  const full: TokenPayload = { ...payload, iat: Date.now() };
  const data = JSON.stringify(full);
  const signature = crypto.createHmac('sha256', SECRET_KEY).update(data).digest('hex');
  return Buffer.from(data).toString('base64url') + '.' + signature;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const dot = token.lastIndexOf('.');
    if (dot < 0) return null;
    const base64Payload = token.slice(0, dot);
    const signature = token.slice(dot + 1);
    const data = Buffer.from(base64Payload, 'base64url').toString('utf8');
    const expected = crypto.createHmac('sha256', SECRET_KEY).update(data).digest('hex');
    if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) {
      return null;
    }
    return JSON.parse(data) as TokenPayload;
  } catch {
    return null;
  }
}

export function generateId(prefix = 'ID'): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}
