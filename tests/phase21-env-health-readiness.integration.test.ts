import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as healthRoute } from '@/app/api/health/route';
import { getSystemHealthSummary } from '@/lib/services/operations-service';
import { invalidateDatabaseReadinessCache } from '@/lib/services/db-readiness';
import { validateSocketStartupEnv } from '../server/create-socket-server';
import { setupTestDatabase } from './helpers/test-db';

describe('Phase 21 — Production Env Diagnostics, Socket Startup Guard & verify:env', () => {
  let cleanupDb: () => Promise<void>;
  const rootDir = process.cwd();
  const scriptPath = path.join(rootDir, 'scripts/check-prod-env.mjs');

  beforeEach(async () => {
    invalidateDatabaseReadinessCache();
    const setup = await setupTestDatabase({ seedPlayers: true });
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    invalidateDatabaseReadinessCache();
    await cleanupDb();
  });

  it('reports boolean-only config readiness flags on /api/health without leaking secrets', async () => {
    const sentinelSession = 'super-secret-session-value-1234567890';
    const sentinelInternal = 'super-secret-internal-value-1234567890';
    const sentinelSocketPublic = 'https://socket-secret-host.example.com';
    const sentinelSocketInternal = 'http://internal-secret-host.internal:4000';

    vi.stubEnv('SESSION_SECRET', sentinelSession);
    vi.stubEnv('INTERNAL_API_SECRET', sentinelInternal);
    vi.stubEnv('NEXT_PUBLIC_SOCKET_URL', sentinelSocketPublic);
    vi.stubEnv('SOCKET_SERVER_INTERNAL_URL', sentinelSocketInternal);

    const res = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true')
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.ok).toBe(true);
    expect(body.config).toEqual({
      sessionSecretConfigured: true,
      internalApiSecretConfigured: true,
      socketPublicUrlConfigured: true,
      socketInternalUrlConfigured: true,
    });

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain(sentinelSession);
    expect(serialized).not.toContain(sentinelInternal);
    expect(serialized).not.toContain(sentinelSocketPublic);
    expect(serialized).not.toContain(sentinelSocketInternal);
  });

  it('fails health.ok (and returns 503) in production when SESSION_SECRET is missing or < 16 chars, but allows unset in test', async () => {
    // Test mode: unset SESSION_SECRET keeps health.ok === true
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('SESSION_SECRET', '');
    vi.stubEnv('INTERNAL_API_SECRET', '');
    vi.stubEnv('NEXT_PUBLIC_SOCKET_URL', '');
    vi.stubEnv('SOCKET_SERVER_INTERNAL_URL', '');

    const testHealth = await getSystemHealthSummary({ forceRefresh: true });
    expect(testHealth.ok).toBe(true);
    expect(testHealth.config).toEqual({
      sessionSecretConfigured: false,
      internalApiSecretConfigured: false,
      socketPublicUrlConfigured: false,
      socketInternalUrlConfigured: false,
    });

    // Production mode: missing SESSION_SECRET flips ok to false and returns 503
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SESSION_SECRET', '');
    vi.stubEnv('NEON_BRANCH', 'production');

    const prodMissing = await getSystemHealthSummary({ forceRefresh: true });
    expect(prodMissing.ok).toBe(false);
    expect(prodMissing.status).toBe('degraded');
    expect(prodMissing.config.sessionSecretConfigured).toBe(false);
    expect(prodMissing.message).toMatch(/SESSION_SECRET/i);

    const prodRes = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true')
    );
    expect(prodRes.status).toBe(503);

    // Production mode: short (<16 char) SESSION_SECRET also fails without leaking value
    const shortSecret = 'short-val';
    vi.stubEnv('SESSION_SECRET', shortSecret);
    const prodShort = await getSystemHealthSummary({ forceRefresh: true });
    expect(prodShort.ok).toBe(false);
    expect(prodShort.config.sessionSecretConfigured).toBe(false);
    expect(JSON.stringify(prodShort)).not.toContain(shortSecret);
  });

  it('validates Socket.IO startup env vars in production and warns when CORS_ORIGIN is unset', () => {
    const devCheck = validateSocketStartupEnv({ NODE_ENV: 'development' });
    expect(devCheck.ok).toBe(true);
    expect(devCheck.missingOrInvalid).toEqual([]);
    expect(devCheck.warnings).toEqual([]);

    const missingProd = validateSocketStartupEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: 'too-short',
    });
    expect(missingProd.ok).toBe(false);
    expect(missingProd.missingOrInvalid).toEqual([
      'DATABASE_URL',
      'SESSION_SECRET (must be at least 16 characters)',
      'INTERNAL_API_SECRET (must be at least 16 characters)',
    ]);
    expect(missingProd.warnings).toHaveLength(1);
    expect(missingProd.warnings[0]).toContain('CORS_ORIGIN');
    expect(JSON.stringify(missingProd)).not.toContain('too-short');

    const validProd = validateSocketStartupEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@host/db?sslmode=require',
      SESSION_SECRET: 'a-strong-session-secret-123456',
      INTERNAL_API_SECRET: 'a-strong-internal-secret-123456',
      CORS_ORIGIN: 'https://iplbidwars.vercel.app',
    });
    expect(validProd.ok).toBe(true);
    expect(validProd.missingOrInvalid).toEqual([]);
    expect(validProd.warnings).toEqual([]);
  });

  it('scripts/check-prod-env.mjs exits 0 when required vars pass and 1 when SESSION_SECRET is missing or < 16 chars without printing values', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibw-p21-env-'));
    try {
      const secretDb = 'postgresql://topsecretuser:topsecretpass@ep-hidden/db';
      const secretSession = 'my-ultra-secret-session-token-1234';
      const secretInternal = 'my-ultra-secret-internal-token-5678';
      const secretAdmin = 'my-ultra-secret-admin-key-9999';
      const shortSession = 'only-nine';

      const writeEnv = (name: string, lines: string[]) => {
        const filePath = path.join(tmpDir, name);
        fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
        return filePath;
      };

      const validFile = writeEnv('valid.env', [
        `DATABASE_URL="${secretDb}"`,
        `SESSION_SECRET=${secretSession}`,
        `INTERNAL_API_SECRET=${secretInternal}`,
        'NEXT_PUBLIC_SOCKET_URL=https://socket.example.com',
        'SOCKET_SERVER_INTERNAL_URL=https://socket.example.com',
        'CORS_ORIGIN=https://app.example.com',
        'TRUST_PROXY_HOPS=1',
        `ADMIN_ACCESS_KEY=${secretAdmin}`,
      ]);
      const validRun = spawnSync(
        process.execPath,
        [scriptPath, '--file', validFile],
        { encoding: 'utf8' }
      );
      expect(validRun.status).toBe(0);
      const validOut = `${validRun.stdout}\n${validRun.stderr}`;
      expect(validOut).toContain('[PASS] SESSION_SECRET');
      expect(validOut).not.toContain(secretDb);
      expect(validOut).not.toContain(secretSession);
      expect(validOut).not.toContain(secretInternal);
      expect(validOut).not.toContain(secretAdmin);

      const missingFile = writeEnv('missing.env', [
        `DATABASE_URL=${secretDb}`,
        `INTERNAL_API_SECRET=${secretInternal}`,
        'NEXT_PUBLIC_SOCKET_URL=https://socket.example.com',
        'SOCKET_SERVER_INTERNAL_URL=https://socket.example.com',
        'CORS_ORIGIN=https://app.example.com',
      ]);
      const missingRun = spawnSync(
        process.execPath,
        [scriptPath, '--file', missingFile],
        { encoding: 'utf8' }
      );
      expect(missingRun.status).toBe(1);
      expect(`${missingRun.stdout}\n${missingRun.stderr}`).toContain(
        '[FAIL] SESSION_SECRET'
      );

      const shortFile = writeEnv('short.env', [
        `DATABASE_URL=${secretDb}`,
        `SESSION_SECRET=${shortSession}`,
        `INTERNAL_API_SECRET=${secretInternal}`,
        'NEXT_PUBLIC_SOCKET_URL=https://socket.example.com',
        'SOCKET_SERVER_INTERNAL_URL=https://socket.example.com',
        'CORS_ORIGIN=https://app.example.com',
      ]);
      const shortRun = spawnSync(
        process.execPath,
        [scriptPath, '--file', shortFile],
        { encoding: 'utf8' }
      );
      expect(shortRun.status).toBe(1);
      const shortOut = `${shortRun.stdout}\n${shortRun.stderr}`;
      expect(shortOut).toContain('[FAIL] SESSION_SECRET');
      expect(shortOut).toContain('len=9, min=16');
      expect(shortOut).not.toContain(shortSession);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
