import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);

const MEDIA_SECRET = process.env.MEDIA_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

export const STORAGE_ROOT = path.resolve('/tmp/viralcut_storage');
fs.mkdirSync(STORAGE_ROOT, { recursive: true });

export interface AuthenticatedUser {
  uid: string;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidSafeId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID_REGEX.test(value);
}

export function resolveUserPath(uid: string, ...segments: string[]): string {
  if (!isValidSafeId(uid)) {
    throw new Error('ID pengguna tidak valid.');
  }
  const userDir = path.resolve(STORAGE_ROOT, uid);
  fs.mkdirSync(userDir, { recursive: true });
  const target = path.resolve(userDir, ...segments);
  if (target !== userDir && !target.startsWith(userDir + path.sep)) {
    throw new Error('Akses path di luar direktori pengguna ditolak.');
  }
  return target;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token autentikasi tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi kosong.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid || !isValidSafeId(decoded.uid)) {
      res.status(401).json({ error: 'Identitas akun tidak valid.' });
      return;
    }
    req.user = {
      uid: decoded.uid,
      email: decoded.email || '',
    };
    next();
  } catch (err) {
    res.status(401).json({
      error: 'Sesi login tidak valid atau sudah kedaluwarsa. Silakan login ulang.',
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

export function signMediaToken(uid: string, resourceType: 'video' | 'export', resourceId: string): string {
  const exp = Date.now() + 2 * 60 * 60 * 1000;
  const payload = `${uid}:${resourceType}:${resourceId}:${exp}`;
  const sig = crypto.createHmac('sha256', MEDIA_SECRET).update(payload).digest('hex');
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

export function verifyMediaToken(
  token: string,
  expectedType: 'video' | 'export',
  expectedResourceId: string,
): { uid: string } | null {
  try {
    const raw = Buffer.from(token, 'base64url').toString('utf-8');
    const parts = raw.split(':');
    if (parts.length !== 5) return null;
    const [uid, resourceType, resourceId, expStr, sig] = parts;
    if (resourceType !== expectedType || resourceId !== expectedResourceId) return null;
    if (!isValidSafeId(uid)) return null;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Date.now() > exp) return null;
    const payload = `${uid}:${resourceType}:${resourceId}:${expStr}`;
    const expectedSig = crypto.createHmac('sha256', MEDIA_SECRET).update(payload).digest('hex');
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return { uid };
  } catch {
    return null;
  }
}
