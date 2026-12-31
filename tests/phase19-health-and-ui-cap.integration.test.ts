import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as healthRoute } from '@/app/api/health/route';
import {
  clearRateLimitBuckets,
  setEnforceRateLimitsInTests,
} from '@/lib/api/rate-limit';
import { setupTestDatabase } from './helpers/test-db';

describe('Phase 19 — Health Refresh Rate-Limiting & UI maxSquad Cap Alignment', () => {
  let cleanupDb: () => Promise<void>;

  beforeEach(async () => {
    const setup = await setupTestDatabase({ seedPlayers: false });
    cleanupDb = setup.cleanup;
    clearRateLimitBuckets();
    setEnforceRateLimitsInTests(false);
  });

  afterEach(async () => {
    setEnforceRateLimitsInTests(false);
    clearRateLimitBuckets();
    await cleanupDb();
  });

  it('rate-limits GET /api/health?refresh=true (10/60s) while keeping normal GET /api/health unthrottled', async () => {
    const clientIp = '203.0.113.19';
    setEnforceRateLimitsInTests(true);

    // First 10 force-refresh calls are allowed (status is 200 or 503 depending on readiness, never 429)
    for (let i = 0; i < 10; i++) {
      const res = await healthRoute(
        new NextRequest('http://localhost:3000/api/health?refresh=true', {
          headers: { 'x-forwarded-for': clientIp },
        })
      );
      expect(res.status).not.toBe(429);
    }

    // 11th force-refresh call is rate-limited with 429 RATE_LIMITED + Retry-After
    const blockedRes = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true', {
        headers: { 'x-forwarded-for': clientIp },
      })
    );
    expect(blockedRes.status).toBe(429);
    const blockedBody = await blockedRes.json();
    expect(blockedBody.code).toBe('RATE_LIMITED');
    expect(Number(blockedRes.headers.get('retry-after'))).toBeGreaterThanOrEqual(
      1
    );

    // Normal unrefreshed health probes stay unthrottled even from the same IP
    for (let i = 0; i < 5; i++) {
      const probeRes = await healthRoute(
        new NextRequest('http://localhost:3000/api/health', {
          headers: { 'x-forwarded-for': clientIp },
        })
      );
      expect(probeRes.status).not.toBe(429);
    }
  });

  it('aligns UI maxSquad clamps to DEFAULT_MAX_SQUAD_SIZE (25) with no 30 clamp remaining', () => {
    const rootDir = process.cwd();
    for (const relPath of [
      'src/components/lobby/RoomSettingsModal.tsx',
      'src/app/rooms/page.tsx',
    ]) {
      const src = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
      expect(src).toContain('DEFAULT_MAX_SQUAD_SIZE');
      expect(src).toContain('Math.min(DEFAULT_MAX_SQUAD_SIZE, maxSquad + 1)');
      expect(src).not.toContain('Math.min(30, maxSquad + 1)');
      expect(src).toContain('disabled={maxSquad >= DEFAULT_MAX_SQUAD_SIZE}');
    }
  });
});
