import type { NextRequest } from 'next/server';
import { RoomServiceError } from '@/lib/services/room-service';

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();
const MAX_BUCKETS = 5000;

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return '127.0.0.1';
}

export function checkSlidingWindowLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): { allowed: boolean; remaining: number } {
  const now = params.nowMs ?? Date.now();
  const cutoff = now - params.windowMs;
  const bucket = buckets.get(params.key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= params.limit) {
    buckets.set(params.key, bucket);
    return { allowed: false, remaining: 0 };
  }

  bucket.timestamps.push(now);
  if (buckets.size >= MAX_BUCKETS) {
    buckets.clear();
  }
  buckets.set(params.key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, params.limit - bucket.timestamps.length),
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
      429
    );
  }
}

export function enforceRequestKeyRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  message?: string
): void {
  // Skip automatic throttling in Vitest unless explicitly tested via checkSlidingWindowLimit
  if (process.env.NODE_ENV === 'test') {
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
  // Skip automatic throttling in Vitest unless explicitly tested via checkSlidingWindowLimit
  if (process.env.NODE_ENV === 'test') {
    return;
  }
  const ip = getClientIp(request);
  enforceKeyedRateLimit({
    key: `${scope}:${ip}`,
    limit,
    windowMs,
  });
}

export function clearRateLimitBuckets(): void {
  buckets.clear();
}
