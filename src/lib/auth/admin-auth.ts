import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { RoomServiceError } from '@/lib/services/room-service';

export const ADMIN_SESSION_COOKIE_NAME = 'ipl_admin_session';
const DEV_FALLBACK_ADMIN_KEY = 'ipl-bidwars-local-dev-admin-key';
const DEV_FALLBACK_SIGNING_SECRET = 'ipl-bidwars-local-dev-session-secret-change-in-prod';
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

let warnedAdminFallback = false;

function getAdminAccessKey(): string {
  const configured = process.env.ADMIN_ACCESS_KEY?.trim();
  if (configured && configured.length >= 8) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new RoomServiceError(
      'ADMIN_NOT_CONFIGURED',
      'ADMIN_ACCESS_KEY is not configured on the server.',
      503
    );
  }
  if (!warnedAdminFallback) {
    warnedAdminFallback = true;
    console.warn(
      '[admin-auth] ADMIN_ACCESS_KEY is not set; using local development fallback key.'
    );
  }
  return DEV_FALLBACK_ADMIN_KEY;
}

function getSigningSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new RoomServiceError(
      'ADMIN_NOT_CONFIGURED',
      'SESSION_SECRET is not configured on the server.',
      503
    );
  }
  return DEV_FALLBACK_SIGNING_SECRET;
}

function timingSafeCompare(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, 'utf8');
  const b = Buffer.from(bStr, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyAdminKey(candidateKey: string | null | undefined): boolean {
  if (!candidateKey || typeof candidateKey !== 'string') return false;
  const expected = getAdminAccessKey();
  return timingSafeCompare(candidateKey.trim(), expected);
}

export function signAdminSessionCookieValue(ttlMs: number = ADMIN_SESSION_TTL_MS): string {
  const payload = {
    role: 'admin',
    exp: Date.now() + ttlMs,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyAdminSessionCookieValue(
  value: string | null | undefined
): boolean {
  if (!value || typeof value !== 'string') return false;
  const parts = value.split('.');
  if (parts.length !== 2) return false;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  if (!timingSafeCompare(signature, expectedSig)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as { role?: string; exp?: number };
    return (
      parsed?.role === 'admin' &&
      typeof parsed.exp === 'number' &&
      Date.now() <= parsed.exp
    );
  } catch {
    return false;
  }
}

export function setAdminSessionCookie(response: NextResponse): void {
  const token = signAdminSessionCookieValue();
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(ADMIN_SESSION_TTL_MS / 1000),
  });
}

export function clearAdminSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export function isAdminAuthenticated(request: NextRequest): boolean {
  const cookieToken = request.cookies.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (verifyAdminSessionCookieValue(cookieToken)) {
    return true;
  }

  const headerKey = request.headers.get('x-admin-key');
  if (verifyAdminKey(headerKey)) {
    return true;
  }

  return false;
}

export function requireAdminAuth(request: NextRequest): void {
  if (!isAdminAuthenticated(request)) {
    throw new RoomServiceError(
      'ADMIN_UNAUTHORIZED',
      'Administrator authentication is required to manage player records.',
      401
    );
  }
}
