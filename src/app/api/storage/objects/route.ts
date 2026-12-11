import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/auth/admin-auth';
import { handleApiError } from '@/lib/api/route-helpers';
import {
  deletePrivateObject,
  downloadPrivateObject,
  getPresignedPrivateObjectUrl,
  NeonStorageError,
} from '@/lib/storage/neon-storage';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const key = request.nextUrl.searchParams.get('key') ?? '';
    const format = request.nextUrl.searchParams.get('format');

    if (format === 'json') {
      const signedUrl = await getPresignedPrivateObjectUrl(key, 3600);
      return NextResponse.json({ ok: true, key, signedUrl });
    }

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
    requireAdminAuth(request);
    const key = request.nextUrl.searchParams.get('key') ?? '';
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
