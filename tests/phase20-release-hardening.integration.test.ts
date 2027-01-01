import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { describe, it, expect, afterEach, vi } from 'vitest';
import nextConfig from '../next.config';
import { createRoomSocketServer } from '../server/create-socket-server';

function collectSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('Phase 20 — Release Hardening (Security Headers, Dead Code & Env Docs)', () => {
  const rootDir = process.cwd();

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('disables poweredByHeader and returns standard security headers from next.config.ts', async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(typeof nextConfig.headers).toBe('function');

    // Non-production header set (no HSTS to avoid affecting local dev/HTTP)
    vi.stubEnv('NODE_ENV', 'test');
    const nonProdRules = await nextConfig.headers!();
    const nonProdRootRule = nonProdRules.find((rule) => rule.source === '/(.*)');
    expect(nonProdRootRule).toBeDefined();

    const nonProdMap = new Map(
      nonProdRootRule!.headers.map((header) => [header.key, header.value])
    );
    expect(nonProdMap.get('X-Content-Type-Options')).toBe('nosniff');
    expect(nonProdMap.get('X-Frame-Options')).toBe('DENY');
    expect(nonProdMap.get('Referrer-Policy')).toBe(
      'strict-origin-when-cross-origin'
    );
    expect(nonProdMap.get('Permissions-Policy')).toBe(
      'camera=(), microphone=(), geolocation=()'
    );
    expect(nonProdMap.has('Strict-Transport-Security')).toBe(false);

    // Production header set adds HSTS
    vi.stubEnv('NODE_ENV', 'production');
    const prodRules = await nextConfig.headers!();
    const prodRootRule = prodRules.find((rule) => rule.source === '/(.*)');
    expect(prodRootRule).toBeDefined();

    const prodMap = new Map(
      prodRootRule!.headers.map((header) => [header.key, header.value])
    );
    expect(prodMap.get('Strict-Transport-Security')).toBe(
      'max-age=31536000; includeSubDomains'
    );
  });

  it('removes dead src/lib/mock-data.ts with zero imports remaining across src/, server/, and e2e/', () => {
    const mockDataPath = path.join(rootDir, 'src/lib/mock-data.ts');
    expect(fs.existsSync(mockDataPath)).toBe(false);

    const files = [
      ...collectSourceFiles(path.join(rootDir, 'src')),
      ...collectSourceFiles(path.join(rootDir, 'server')),
      ...collectSourceFiles(path.join(rootDir, 'e2e')),
    ];

    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('mock-data')) {
        offenders.push(path.relative(rootDir, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('documents all critical production environment variables in .env.example', () => {
    const envExamplePath = path.join(rootDir, '.env.example');
    const envExample = fs.readFileSync(envExamplePath, 'utf8');
    const requiredKeys = [
      'DATABASE_URL',
      'DATABASE_URL_UNPOOLED',
      'SESSION_SECRET',
      'INTERNAL_API_SECRET',
      'ADMIN_ACCESS_KEY',
      'TRUST_PROXY_HOPS',
      'NEXT_PUBLIC_SOCKET_URL',
      'SOCKET_SERVER_INTERNAL_URL',
      'CORS_ORIGIN',
    ];

    for (const key of requiredKeys) {
      expect(
        new RegExp(`^${key}=`, 'm').test(envExample),
        `.env.example must define ${key}=`
      ).toBe(true);
    }
  });

  it('sets X-Content-Type-Options: nosniff and Cache-Control: no-store on socket server /health and /internal/emit', async () => {
    const httpServer = http.createServer();
    const io = createRoomSocketServer(httpServer, {
      internalSecret: 'phase20-test-secret',
      bootstrapOnStart: false,
    });

    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    try {
      const address = httpServer.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const healthRes = await fetch(`${baseUrl}/health`);
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(healthRes.headers.get('cache-control')).toBe('no-store');
      const healthBody = await healthRes.json();
      expect(healthBody.ok).toBe(true);

      const emitRes = await fetch(`${baseUrl}/internal/emit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(emitRes.status).toBe(401);
      expect(emitRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(emitRes.headers.get('cache-control')).toBe('no-store');
    } finally {
      await new Promise<void>((resolve) => io.close(() => resolve()));
      if (httpServer.listening) {
        await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      }
    }
  });
});
