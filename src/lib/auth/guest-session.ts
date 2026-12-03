import crypto from 'node:crypto';
import type { NextResponse } from 'next/server';
import { normalizeRoomCode } from '@/lib/validation/rooms';

/**
 * MVP Temporary Guest Identity Utilities
 *
 * Security model & documented limitations:
 * - Guests receive a cryptographically random 256-bit session token stored ONLY in an
 *   HttpOnly cookie scoped per room (`ipl_room_<CODE>`). Its SHA-256 hash is persisted
 *   in PostgreSQL (`participants.session_token_hash`), so browser JS / localStorage never
 *   has access to raw session credentials.
 * - Cross-origin Socket.IO connections (e.g. Vercel frontend -> separate Node Socket.IO
 *   server) authenticate with a short-lived HMAC-SHA256 socket ticket held strictly in
 *   React memory (never persisted to localStorage) and verified against the database.
 * - Limitations: This provides room-scoped guest session continuity, NOT permanent user
 *   accounts. Clearing browser cookies or switching devices creates a new guest identity,
 *   and there is no password/OAuth recovery for a lost guest session.
 */

const DEV_FALLBACK_SECRET = 'ipl-bidwars-local-dev-session-secret-change-in-prod';
const SOCKET_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 hours

let warnedFallbackSecret = false;

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'SESSION_SECRET environment variable must be set (at least 16 characters) in production.'
    );
  }
  if (!warnedFallbackSecret) {
    warnedFallbackSecret = true;
    console.warn(
      '[auth] SESSION_SECRET is not set; using local development fallback secret.'
    );
  }
  return DEV_FALLBACK_SECRET;
}

export function getRoomCookieName(roomCode: string): string {
  const normalized = normalizeRoomCode(roomCode).replace(/[^A-Z0-9]/g, '');
  return `ipl_room_${normalized}`;
}

export function generateGuestSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function verifySessionTokenHash(
  rawToken: string | null | undefined,
  storedHash: string
): boolean {
  if (!rawToken || !storedHash) return false;
  const candidateHash = hashSessionToken(rawToken);
  const a = Buffer.from(candidateHash, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function setRoomSessionCookie(
  response: NextResponse,
  roomCode: string,
  sessionToken: string,
  secureCookie?: boolean
): void {
  response.cookies.set({
    name: getRoomCookieName(roomCode),
    value: sessionToken,
    httpOnly: true,
    sameSite: 'lax',
    secure:
      typeof secureCookie === 'boolean'
        ? secureCookie
        : process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  });
}

export function clearRoomSessionCookie(
  response: NextResponse,
  roomCode: string,
  secureCookie?: boolean
): void {
  response.cookies.set({
    name: getRoomCookieName(roomCode),
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure:
      typeof secureCookie === 'boolean'
        ? secureCookie
        : process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export interface SocketTokenPayload {
  participantId: string;
  roomId: string;
  exp: number;
}

export function signSocketToken(
  participantId: string,
  roomId: string,
  ttlMs: number = SOCKET_TOKEN_TTL_MS
): string {
  const payload: SocketTokenPayload = {
    participantId,
    roomId,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySocketToken(token: string | null | undefined): SocketTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SocketTokenPayload;

    if (
      !parsed ||
      typeof parsed.participantId !== 'string' ||
      typeof parsed.roomId !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }

    if (Date.now() > parsed.exp) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}
