import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/auth/admin-auth';
import { handleApiError } from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';
import {
  NeonStorageError,
  uploadPrivateImageObject,
} from '@/lib/storage/neon-storage';

export async function POST(request: NextRequest) {
  try {
    enforceRequestRateLimit(request, 'storage-upload', 10, 60_000);
    requireAdminAuth(request);

    const formData = await request.formData();
    const file = formData.get('file');
    const rawFolder = formData.get('folder');
    const folder = rawFolder === 'uploads' ? 'uploads' : 'players';

    if (!(file instanceof File)) {
      throw new NeonStorageError(
        'MISSING_FILE',
        'A multipart "file" field is required.',
        400
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const uploaded = await uploadPrivateImageObject({
      folder,
      body: bytes,
      contentType: file.type || 'application/octet-stream',
      originalFilename: file.name,
    });

    return NextResponse.json(
      {
        ok: true,
        ...uploaded,
      },
      { status: 201 }
    );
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
