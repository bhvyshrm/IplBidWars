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

export function getNeonPostgresUrl(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) {
    throw new Error(
      'DATABASE_URL environment variable is not set. Configure your Neon PostgreSQL connection string.'
    );
  }

  const { postgres } = parseEnv(neonProjectConfig, ['DATABASE_URL']);
  return postgres.databaseUrl.trim();
}

export function getNeonPostgresUnpooledUrl(): string {
  const raw = process.env.DATABASE_URL_UNPOOLED?.trim();
  if (!raw) {
    throw new Error(
      'DATABASE_URL_UNPOOLED environment variable is not set. Configure your direct Neon PostgreSQL connection string.'
    );
  }

  const { postgres } = parseEnv(neonProjectConfig, ['DATABASE_URL_UNPOOLED']);
  return postgres.databaseUrlUnpooled.trim();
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
