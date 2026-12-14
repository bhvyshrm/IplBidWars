import { parseEnv } from '@neon/env';
import neonProjectConfig from '../../neon';

export const NEON_UPLOADS_BUCKET = 'uploads' as const;

export interface NeonStorageConfig {
  accessKeyId: string;
  secretAccessKey: string;
  endpoint: string;
  region: string;
  bucket: typeof NEON_UPLOADS_BUCKET;
}

export class DatabaseConfigError extends Error {
  public readonly code: 'DATABASE_URL_MISSING' | 'DATABASE_URL_INVALID';

  constructor(
    code: 'DATABASE_URL_MISSING' | 'DATABASE_URL_INVALID',
    message: string
  ) {
    super(message);
    this.name = 'DatabaseConfigError';
    this.code = code;
  }
}

let warnedNonPooledAppUrl = false;

function assertValidPostgresUri(
  uri: string,
  varName: 'DATABASE_URL' | 'DATABASE_URL_UNPOOLED'
): string {
  const trimmed = uri.trim();
  const hasWrappingQuotes =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"));
  const hasCliPrefix = /^psql\s+/i.test(trimmed);
  const hasInternalWhitespace = /\s/.test(trimmed);

  const parsed =
    !hasWrappingQuotes && !hasCliPrefix && !hasInternalWhitespace
      ? parsePostgresUrlSafe(trimmed)
      : null;

  if (!parsed || !parsed.hostname || !parsed.pathname.replace(/^\/+/, '')) {
    throw new DatabaseConfigError(
      'DATABASE_URL_INVALID',
      `${varName} environment variable is invalid (expected a valid postgresql:// connection URI without surrounding quotes or CLI prefixes).`
    );
  }
  return trimmed;
}

export function getNeonPostgresUrl(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) {
    throw new DatabaseConfigError(
      'DATABASE_URL_MISSING',
      'DATABASE_URL environment variable is not set. Configure your Neon PostgreSQL connection string.'
    );
  }

  // Validate raw URI format before passing to @neon/env so quotes/prefixes/whitespace always produce DATABASE_URL_INVALID
  const validatedRaw = assertValidPostgresUri(raw, 'DATABASE_URL');
  const { postgres } = parseEnv(neonProjectConfig, ['DATABASE_URL']);
  const resolved = assertValidPostgresUri(
    postgres.databaseUrl ?? validatedRaw,
    'DATABASE_URL'
  );

  const parsed = parsePostgresUrlSafe(resolved);
  if (
    parsed &&
    parsed.hostname.toLowerCase().endsWith('.neon.tech') &&
    !parsed.hostname.toLowerCase().includes('-pooler') &&
    process.env.NODE_ENV !== 'test' &&
    !warnedNonPooledAppUrl
  ) {
    warnedNonPooledAppUrl = true;
    console.warn(
      '[db] DATABASE_URL targets a direct Neon endpoint instead of the -pooler endpoint; pooled connections are recommended for application traffic.'
    );
  }

  return resolved;
}

export function getNeonPostgresUnpooledUrl(): string {
  const raw = process.env.DATABASE_URL_UNPOOLED?.trim();
  if (!raw) {
    throw new DatabaseConfigError(
      'DATABASE_URL_MISSING',
      'DATABASE_URL_UNPOOLED environment variable is not set. Configure your direct Neon PostgreSQL connection string.'
    );
  }

  const validatedRaw = assertValidPostgresUri(raw, 'DATABASE_URL_UNPOOLED');
  const { postgres } = parseEnv(neonProjectConfig, ['DATABASE_URL_UNPOOLED']);
  return assertValidPostgresUri(
    postgres.databaseUrlUnpooled ?? validatedRaw,
    'DATABASE_URL_UNPOOLED'
  );
}

export function isNeonStorageConfigured(): boolean {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID?.trim() &&
      process.env.AWS_SECRET_ACCESS_KEY?.trim() &&
      process.env.AWS_ENDPOINT_URL_S3?.trim() &&
      process.env.AWS_REGION?.trim()
  );
}

export function getNeonStorageConfig(): NeonStorageConfig {
  const { storage } = parseEnv(neonProjectConfig, [
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_ENDPOINT_URL_S3',
    'AWS_REGION',
  ]);

  return {
    accessKeyId: storage.accessKeyId.trim(),
    secretAccessKey: storage.secretAccessKey.trim(),
    endpoint: storage.endpoint.trim(),
    region: storage.region.trim(),
    bucket: NEON_UPLOADS_BUCKET,
  };
}

export function getNeonBranchMetadata(): {
  branchName: string | null;
  branchId: string | null;
} {
  return {
    branchName: process.env.NEON_BRANCH?.trim() || null,
    branchId: process.env.NEON_BRANCH_ID?.trim() || null,
  };
}

export type PostgresEndpointMode = 'pooled' | 'direct' | 'unknown';

export interface PostgresUrlInspection {
  configured: boolean;
  valid: boolean;
  endpointMode: PostgresEndpointMode;
  isNeonHost: boolean;
  sslMode: string | null;
  databaseName: string | null;
  issues: string[];
}

export interface DatabaseEnvironmentValidation {
  ok: boolean;
  nodeEnv: string;
  neonBranch: string | null;
  neonBranchIdPresent: boolean;
  pooled: PostgresUrlInspection;
  unpooled: PostgresUrlInspection;
  sameDatabaseName: boolean | null;
  sameNeonEndpointBase: boolean | null;
  productionTargetInNonProd: boolean;
  requiredAppSecrets: {
    sessionSecretConfigured: boolean;
    adminAccessKeyConfigured: boolean;
    internalApiSecretConfigured: boolean;
  };
  storageConfigured: boolean;
  issues: string[];
  warnings: string[];
}

function parsePostgresUrlSafe(rawUrl: string | undefined): URL | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Inspects a PostgreSQL connection URL without ever returning credentials,
 * usernames, hostnames, or raw connection strings.
 */
export function inspectPostgresUrl(
  rawUrl: string | undefined,
  expectedMode: 'pooled' | 'direct'
): PostgresUrlInspection {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return {
      configured: false,
      valid: false,
      endpointMode: 'unknown',
      isNeonHost: false,
      sslMode: null,
      databaseName: null,
      issues: [],
    };
  }

  const parsed = parsePostgresUrlSafe(trimmed);
  if (!parsed) {
    return {
      configured: true,
      valid: false,
      endpointMode: 'unknown',
      isNeonHost: false,
      sslMode: null,
      databaseName: null,
      issues: [
        `Invalid PostgreSQL URL format for ${expectedMode === 'pooled' ? 'DATABASE_URL' : 'DATABASE_URL_UNPOOLED'}.`,
      ],
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  const isNeonHost = hostname.endsWith('.neon.tech');
  const endpointMode: PostgresEndpointMode = hostname.includes('-pooler')
    ? 'pooled'
    : hostname.length > 0
    ? 'direct'
    : 'unknown';
  const sslMode = parsed.searchParams.get('sslmode');
  const databaseName = parsed.pathname.replace(/^\/+/, '') || null;
  const issues: string[] = [];

  if (!databaseName) {
    issues.push(
      `Missing database name in ${expectedMode === 'pooled' ? 'DATABASE_URL' : 'DATABASE_URL_UNPOOLED'}.`
    );
  }

  if (
    isNeonHost &&
    sslMode !== 'require' &&
    sslMode !== 'verify-full' &&
    sslMode !== 'verify-ca'
  ) {
    issues.push(
      `${expectedMode === 'pooled' ? 'DATABASE_URL' : 'DATABASE_URL_UNPOOLED'} should specify sslmode=require for Neon PostgreSQL.`
    );
  }

  if (expectedMode === 'pooled' && isNeonHost && endpointMode !== 'pooled') {
    issues.push(
      'DATABASE_URL should use a Neon pooled (-pooler) endpoint for application query traffic.'
    );
  }

  if (expectedMode === 'direct' && endpointMode === 'pooled') {
    issues.push(
      'DATABASE_URL_UNPOOLED must use a direct (non-pooler) endpoint for migrations and exports.'
    );
  }

  return {
    configured: true,
    valid: issues.length === 0,
    endpointMode,
    isNeonHost,
    sslMode,
    databaseName,
    issues,
  };
}

/**
 * Validates database and operational environment variables without exposing any secret values.
 */
export function validateDatabaseEnvironment(options?: {
  requireUnpooled?: boolean;
}): DatabaseEnvironmentValidation {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const { branchName, branchId } = getNeonBranchMetadata();
  const rawPooled = process.env.DATABASE_URL;
  const rawUnpooled = process.env.DATABASE_URL_UNPOOLED;

  const pooled = inspectPostgresUrl(rawPooled, 'pooled');
  const unpooled = inspectPostgresUrl(rawUnpooled, 'direct');

  const issues: string[] = [];
  const warnings: string[] = [];

  if (!pooled.configured) {
    issues.push('DATABASE_URL environment variable is not set.');
  } else {
    issues.push(...pooled.issues);
  }

  if (!unpooled.configured) {
    if (options?.requireUnpooled) {
      issues.push('DATABASE_URL_UNPOOLED environment variable is not set.');
    } else {
      warnings.push(
        'DATABASE_URL_UNPOOLED is not set; Drizzle migrations require a direct (unpooled) connection.'
      );
    }
  } else {
    issues.push(...unpooled.issues);
  }

  const parsedPooled = parsePostgresUrlSafe(rawPooled);
  const parsedUnpooled = parsePostgresUrlSafe(rawUnpooled);
  let sameDatabaseName: boolean | null = null;
  let sameNeonEndpointBase: boolean | null = null;

  if (parsedPooled && parsedUnpooled) {
    sameDatabaseName = parsedPooled.pathname === parsedUnpooled.pathname;
    if (!sameDatabaseName) {
      issues.push(
        'DATABASE_URL and DATABASE_URL_UNPOOLED point to different database names.'
      );
    }

    const basePooled = parsedPooled.hostname
      .toLowerCase()
      .replace('-pooler.', '.');
    const baseUnpooled = parsedUnpooled.hostname
      .toLowerCase()
      .replace('-pooler.', '.');
    sameNeonEndpointBase = basePooled === baseUnpooled;
    if (!sameNeonEndpointBase) {
      issues.push(
        'DATABASE_URL and DATABASE_URL_UNPOOLED point to different database endpoints or branches.'
      );
    }
  }

  const productionTargetInNonProd =
    nodeEnv !== 'production' &&
    nodeEnv !== 'test' &&
    branchName?.toLowerCase() === 'production';

  if (productionTargetInNonProd) {
    warnings.push(
      `Non-production runtime (NODE_ENV=${nodeEnv}) is configured with NEON_BRANCH=production. Use a dedicated Neon development branch for local work.`
    );
  }

  const sessionSecretConfigured = Boolean(
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
  );
  const adminAccessKeyConfigured = Boolean(
    process.env.ADMIN_ACCESS_KEY &&
      process.env.ADMIN_ACCESS_KEY.trim().length >= 8
  );
  const internalApiSecretConfigured = Boolean(
    process.env.INTERNAL_API_SECRET &&
      process.env.INTERNAL_API_SECRET.trim().length >= 8
  );

  if (nodeEnv === 'production') {
    if (!sessionSecretConfigured) {
      issues.push('SESSION_SECRET must be configured (16+ chars) in production.');
    }
    if (!adminAccessKeyConfigured) {
      issues.push('ADMIN_ACCESS_KEY must be configured (8+ chars) in production.');
    }
    if (!internalApiSecretConfigured) {
      warnings.push(
        'INTERNAL_API_SECRET is not configured; multiplayer Socket.IO internal emit requires it in production.'
      );
    }
  }

  return {
    ok: issues.length === 0,
    nodeEnv,
    neonBranch: branchName,
    neonBranchIdPresent: Boolean(branchId),
    pooled,
    unpooled,
    sameDatabaseName,
    sameNeonEndpointBase,
    productionTargetInNonProd,
    requiredAppSecrets: {
      sessionSecretConfigured,
      adminAccessKeyConfigured,
      internalApiSecretConfigured,
    },
    storageConfigured: isNeonStorageConfigured(),
    issues,
    warnings,
  };
}
