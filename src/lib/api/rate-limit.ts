import { isIP } from 'node:net';
import type { NextRequest } from 'next/server';
import { RoomServiceError } from '@/lib/services/room-service';

interface RateBucket {
  timestamps: number[];
  expiresAt: number;
  blockedUntil: number;
}

export const MAX_RATE_LIMIT_BUCKETS = 5000;
const MAX_IP_LENGTH = 64;
const buckets = new Map<string, RateBucket>();
let enforceInTests = false;

function getTrustedProxyHops(): number {
  const raw = process.env.TRUST_PROXY_HOPS;
  if (raw === undefined) return 1;
  const trimmed = raw.trim();
  if (trimmed === '') return 1;
  if (!/^\d+$/.test(trimmed)) return 1;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return 1;
  return parsed;
}

/**
 * Walks a comma-separated forwarded header from the right to avoid allocating
 * large arrays on crafted headers, returning the entry `trustedHops` from the
 * right (clamped to the leftmost non-empty entry if fewer hops exist).
 */
function extractRightmostHeaderIp(
  headerValue: string,
  trustedHops: number
): string | null {
  let end = headerValue.length;
  let seen = 0;
  let leftmostNonEmpty: string | null = null;

  while (end > 0) {
    const commaIdx = headerValue.lastIndexOf(',', end - 1);
    const start = commaIdx === -1 ? 0 : commaIdx + 1;
    const rawSegment = headerValue.slice(start, end).trim();
    if (rawSegment.length > 0) {
      seen += 1;
      leftmostNonEmpty = rawSegment;
      if (seen === trustedHops) {
        return rawSegment;
      }
    }
    if (commaIdx === -1) break;
    end = commaIdx;
  }

  return leftmostNonEmpty;
}

function isValidPort(portStr: string): boolean {
  if (!/^\d{1,5}$/.test(portStr)) return false;
  const port = Number.parseInt(portStr, 10);
  return port >= 0 && port <= 65535;
}

export function sanitizeIpAddress(raw: string): string {
  let value = raw.trim();
  if (!value || value.length > MAX_IP_LENGTH) {
    return 'unknown';
  }

  // Handle bracketed IPv6, optionally with :port (e.g. "[2001:db8::1]:443")
  if (value.startsWith('[')) {
    const closeIdx = value.indexOf(']');
    if (closeIdx === -1) return 'unknown';
    const remainder = value.slice(closeIdx + 1);
    if (remainder.length > 0) {
      if (!remainder.startsWith(':') || !isValidPort(remainder.slice(1))) {
        return 'unknown';
      }
    }
    value = value.slice(1, closeIdx);
  } else {
    // Handle IPv4 with optional :port (e.g. "203.0.113.5:12345")
    const ipv4PortMatch = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/.exec(value);
    if (ipv4PortMatch) {
      if (!isValidPort(ipv4PortMatch[2])) {
        return 'unknown';
      }
      value = ipv4PortMatch[1];
    }
  }

  if (!value || value.length > MAX_IP_LENGTH || isIP(value) === 0) {
    return 'unknown';
  }

  return value.toLowerCase();
}

export function getClientIp(request: NextRequest): string {
  const trustedHops = getTrustedProxyHops();

  if (trustedHops > 0) {
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded !== null) {
      const candidate = extractRightmostHeaderIp(forwarded, trustedHops);
      if (candidate !== null) {
        return sanitizeIpAddress(candidate);
      }
    }

    const cfConnectingIp = request.headers.get('cf-connecting-ip')?.trim();
    if (cfConnectingIp) {
      return sanitizeIpAddress(cfConnectingIp);
    }

    const vercelForwarded = request.headers.get('x-vercel-forwarded-for');
    if (vercelForwarded !== null) {
      const candidate = extractRightmostHeaderIp(vercelForwarded, trustedHops);
      if (candidate !== null) {
        return sanitizeIpAddress(candidate);
      }
    }

    const realIp = request.headers.get('x-real-ip')?.trim();
    if (realIp) {
      return sanitizeIpAddress(realIp);
    }
  }

  const requestIp = (request as NextRequest & { ip?: unknown }).ip;
  if (typeof requestIp === 'string' && requestIp.trim().length > 0) {
    return sanitizeIpAddress(requestIp);
  }

  return '127.0.0.1';
}

function evictBucketsIfNeeded(now: number): void {
  if (buckets.size < MAX_RATE_LIMIT_BUCKETS) {
    return;
  }

  // Pass 1: prune all expired buckets
  for (const [key, entry] of buckets) {
    if (entry.expiresAt <= now) {
      buckets.delete(key);
    }
  }
  if (buckets.size < MAX_RATE_LIMIT_BUCKETS) {
    return;
  }

  // Pass 2: evict oldest non-blocked entries (Map preserves insertion/LRU order)
  for (const [key, entry] of buckets) {
    if (entry.blockedUntil <= now) {
      buckets.delete(key);
      if (buckets.size < MAX_RATE_LIMIT_BUCKETS) {
        return;
      }
    }
  }

  // Pass 3: absolute bound fallback if every bucket is actively blocked
  for (const key of buckets.keys()) {
    buckets.delete(key);
    if (buckets.size < MAX_RATE_LIMIT_BUCKETS) {
      return;
    }
  }
}

export function checkSlidingWindowLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
  retryAfterSeconds: number;
} {
  const now = params.nowMs ?? Date.now();
  const cutoff = now - params.windowMs;
  const existing = buckets.get(params.key);
  const timestamps = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  // Delete before re-inserting so recently accessed keys move to the newest tail (LRU)
  if (existing) {
    buckets.delete(params.key);
  }

  if (timestamps.length >= params.limit) {
    const oldest = timestamps[0] ?? now;
    const newest = timestamps[timestamps.length - 1] ?? now;
    const retryAfterMs = Math.max(1000, oldest + params.windowMs - now);
    buckets.set(params.key, {
      timestamps,
      expiresAt: newest + params.windowMs,
      blockedUntil: oldest + params.windowMs,
    });
    return {
      allowed: false,
      remaining: 0,
      retryAfterMs,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  timestamps.push(now);
  evictBucketsIfNeeded(now);
  buckets.set(params.key, {
    timestamps,
    expiresAt: now + params.windowMs,
    blockedUntil: 0,
  });

  return {
    allowed: true,
    remaining: Math.max(0, params.limit - timestamps.length),
    retryAfterMs: 0,
    retryAfterSeconds: 0,
  };
}

export function enforceKeyedRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  message?: string;
  nowMs?: number;
}): void {
  const res = checkSlidingWindowLimit({
    key: params.key,
    limit: params.limit,
    windowMs: params.windowMs,
    nowMs: params.nowMs,
  });
  if (!res.allowed) {
    throw new RoomServiceError(
      'RATE_LIMITED',
      params.message ??
        'Too many requests. Please wait a moment before trying again.',
      429,
      { retryAfterMs: res.retryAfterMs }
    );
  }
}

export function setEnforceRateLimitsInTests(enabled: boolean): void {
  enforceInTests = enabled;
}

export function enforceRequestKeyRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  message?: string
): void {
  // Skip automatic throttling in Vitest unless explicitly opted in for rate-limit tests
  if (process.env.NODE_ENV === 'test' && !enforceInTests) {
    return;
  }
  enforceKeyedRateLimit({ key, limit, windowMs, message });
}

export function enforceRequestRateLimit(
  request: NextRequest,
  scope: string,
  limit: number,
  windowMs: number
): void {
  // Skip automatic throttling in Vitest unless explicitly opted in for rate-limit tests
  if (process.env.NODE_ENV === 'test' && !enforceInTests) {
    return;
  }
  const ip = getClientIp(request);
  enforceKeyedRateLimit({
    key: `${scope}:${ip}`,
    limit,
    windowMs,
  });
}

export function getRateLimitBucketCount(): number {
  return buckets.size;
}

export function clearRateLimitBuckets(): void {
  buckets.clear();
}
