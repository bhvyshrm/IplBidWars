import crypto from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  getNeonStorageConfig,
  isNeonStorageConfigured,
  NEON_UPLOADS_BUCKET,
} from '@/lib/neon-env';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

export interface StorageBackend {
  putObject(params: {
    key: string;
    body: Uint8Array;
    contentType: string;
    cacheControl?: string;
  }): Promise<{ key: string; etag: string | null }>;
  getObject(key: string): Promise<{
    body: Uint8Array;
    contentType: string;
    etag: string | null;
  } | null>;
  getPresignedUrl(key: string, expiresIn?: number): Promise<string>;
  deleteObject(key: string): Promise<void>;
  listObjects(prefix?: string, maxKeys?: number): Promise<string[]>;
}

const globalForStorage = globalThis as unknown as {
  __iplBidWarsS3Client?: S3Client;
  __iplBidWarsS3CacheKey?: string;
  __iplBidWarsTestStorage?: StorageBackend | null;
};

export function setTestStorageBackend(backend: StorageBackend | null): void {
  globalForStorage.__iplBidWarsTestStorage = backend;
}

export class NeonStorageError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status: number = 500) {
    super(message);
    this.name = 'NeonStorageError';
    this.code = code;
    this.status = status;
  }
}

function getS3Client(): { client: S3Client; bucket: string } {
  if (!isNeonStorageConfigured()) {
    throw new NeonStorageError(
      'STORAGE_NOT_CONFIGURED',
      'Neon Object Storage is not configured (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION are required).',
      503
    );
  }

  const cfg = getNeonStorageConfig();
  const cacheKey = `${cfg.endpoint}|${cfg.region}|${cfg.accessKeyId}`;

  if (
    globalForStorage.__iplBidWarsS3Client &&
    globalForStorage.__iplBidWarsS3CacheKey === cacheKey
  ) {
    return { client: globalForStorage.__iplBidWarsS3Client, bucket: cfg.bucket };
  }

  // Neon Object Storage requires path-style addressing and SigV4 credentials
  const client = new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });

  globalForStorage.__iplBidWarsS3Client = client;
  globalForStorage.__iplBidWarsS3CacheKey = cacheKey;

  return { client, bucket: cfg.bucket };
}

export function sanitizeStorageKey(rawKey: string): string {
  const key = rawKey.trim().replace(/^\/+/, '');
  if (
    !key ||
    key.length > 256 ||
    key.includes('..') ||
    key.includes('\\') ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(key)
  ) {
    throw new NeonStorageError(
      'INVALID_STORAGE_KEY',
      'Invalid object storage key.',
      400
    );
  }
  return key;
}

export function buildStorageObjectKey(
  folder: 'players' | 'uploads',
  contentType: string,
  originalFilename?: string
): string {
  const normalizedMime = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  const ext = MIME_TO_EXT[normalizedMime] ?? 'bin';
  const baseName = (originalFilename ?? 'asset')
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  const suffix = crypto.randomUUID().slice(0, 12);
  return `${folder}/${baseName || 'asset'}-${suffix}.${ext}`;
}

export function buildObjectProxyUrl(key: string): string {
  return `/api/storage/objects?key=${encodeURIComponent(key)}`;
}

function getBackend(): StorageBackend {
  if (globalForStorage.__iplBidWarsTestStorage) {
    return globalForStorage.__iplBidWarsTestStorage;
  }

  const { client, bucket } = getS3Client();

  return {
    async putObject({ key, body, contentType, cacheControl }) {
      const res = await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: cacheControl ?? 'private, max-age=31536000, immutable',
        })
      );
      return { key, etag: res.ETag ?? null };
    },
    async getObject(key) {
      try {
        const res = await client.send(
          new GetObjectCommand({
            Bucket: bucket,
            Key: key,
          })
        );
        const bytes = await res.Body?.transformToByteArray();
        if (!bytes) return null;
        return {
          body: bytes,
          contentType: res.ContentType || 'application/octet-stream',
          etag: res.ETag ?? null,
        };
      } catch (err: unknown) {
        const status = (err as { $metadata?: { httpStatusCode?: number } })
          ?.$metadata?.httpStatusCode;
        const name = (err as { name?: string })?.name;
        if (status === 404 || name === 'NoSuchKey') {
          return null;
        }
        throw err;
      }
    },
    async getPresignedUrl(key, expiresIn = 3600) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
        { expiresIn }
      );
    },
    async deleteObject(key) {
      await client.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: key,
        })
      );
    },
    async listObjects(prefix, maxKeys = 50) {
      const res = await client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: prefix,
          MaxKeys: maxKeys,
        })
      );
      return (res.Contents ?? [])
        .map((item) => item.Key)
        .filter((k): k is string => Boolean(k));
    },
  };
}

export async function uploadPrivateImageObject(params: {
  folder?: 'players' | 'uploads';
  key?: string;
  body: Uint8Array;
  contentType: string;
  originalFilename?: string;
}): Promise<{
  bucket: string;
  key: string;
  url: string;
  signedUrl: string;
  etag: string | null;
}> {
  const mime = params.contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    throw new NeonStorageError(
      'UNSUPPORTED_MEDIA_TYPE',
      'Only PNG, JPEG, WEBP, GIF, and SVG images are supported.',
      400
    );
  }
  if (params.body.byteLength === 0) {
    throw new NeonStorageError(
      'EMPTY_FILE',
      'Uploaded file cannot be empty.',
      400
    );
  }
  if (params.body.byteLength > MAX_UPLOAD_BYTES) {
    throw new NeonStorageError(
      'FILE_TOO_LARGE',
      'Image must be 5 MB or smaller.',
      413
    );
  }

  const folder = params.folder ?? 'players';
  const key = params.key
    ? sanitizeStorageKey(params.key)
    : buildStorageObjectKey(folder, mime, params.originalFilename);

  const backend = getBackend();
  const { etag } = await backend.putObject({
    key,
    body: params.body,
    contentType: mime,
  });
  const signedUrl = await backend.getPresignedUrl(key, 3600);

  return {
    bucket: NEON_UPLOADS_BUCKET,
    key,
    url: buildObjectProxyUrl(key),
    signedUrl,
    etag,
  };
}

export async function downloadPrivateObject(rawKey: string) {
  const key = sanitizeStorageKey(rawKey);
  const backend = getBackend();
  return backend.getObject(key);
}

export async function getPresignedPrivateObjectUrl(
  rawKey: string,
  expiresIn: number = 3600
): Promise<string> {
  const key = sanitizeStorageKey(rawKey);
  const backend = getBackend();
  return backend.getPresignedUrl(key, expiresIn);
}

export async function deletePrivateObject(rawKey: string): Promise<void> {
  const key = sanitizeStorageKey(rawKey);
  const backend = getBackend();
  await backend.deleteObject(key);
}

export async function listPrivateObjects(
  prefix?: string,
  maxKeys: number = 50
): Promise<string[]> {
  const backend = getBackend();
  return backend.listObjects(prefix, maxKeys);
}
