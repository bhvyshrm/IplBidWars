import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/auth/admin-auth';
import { handleApiError } from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';
import { RoomServiceError } from '@/lib/services/room-service';
import {
  deletePrivateObject,
  downloadPrivateObject,
  getPresignedPrivateObjectUrl,
  NeonStorageError,
  sanitizeStorageKey,
} from '@/lib/storage/neon-storage';

export const dynamic = 'force-dynamic';

function parseAndValidateObjectKey(rawKey: string | null): string {
  const trimmed = (rawKey ?? '').trim();
  if (
    !trimmed ||
    trimmed.startsWith('/') ||
    trimmed.length > 256 ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(trimmed)
  ) {
    throw new RoomServiceError(
      'VALIDATION_ERROR',
      'Invalid or missing object storage key.',
      400
    );
  }
  return sanitizeStorageKey(trimmed);
}

export async function GET(request: NextRequest) {
  try {
    const format = request.nextUrl.searchParams.get('format');

    if (format === 'json') {
      enforceRequestRateLimit(request, 'storage-object-presign', 20, 60_000);
      requireAdminAuth(request);
      const key = parseAndValidateObjectKey(
        request.nextUrl.searchParams.get('key')
      );
      const signedUrl = await getPresignedPrivateObjectUrl(key, 3600);
      return NextResponse.json({ ok: true, key, signedUrl });
    }

    enforceRequestRateLimit(request, 'storage-object-read', 120, 60_000);
    const key = parseAndValidateObjectKey(
      request.nextUrl.searchParams.get('key')
    );

    const obj = await downloadPrivateObject(key);
    if (!obj) {
      return NextResponse.json(
        { error: 'Object not found.', code: 'OBJECT_NOT_FOUND' },
        { status: 404 }
      );
    }

    const headers = new Headers({
      'Content-Type': obj.contentType,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });

    if (obj.contentType.includes('svg')) {
      headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    }

    if (obj.etag) {
      headers.set('ETag', obj.etag);
    }

    return new NextResponse(Buffer.from(obj.body), {
      status: 200,
      headers,
    });
  } catch (err) {
    if (err instanceof NeonStorageError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    enforceRequestRateLimit(request, 'storage-object-delete', 20, 60_000);
    requireAdminAuth(request);
    const key = parseAndValidateObjectKey(
      request.nextUrl.searchParams.get('key')
    );
    await deletePrivateObject(key);
    return NextResponse.json({ ok: true, deleted: true, key });
  } catch (err) {
    if (err instanceof NeonStorageError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return handleApiError(err);
  }
}
