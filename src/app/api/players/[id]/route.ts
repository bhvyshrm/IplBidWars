import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAuth } from '@/lib/auth/admin-auth';
import { handleApiError, parseJsonBody } from '@/lib/api/route-helpers';
import { getPlayerById, updatePlayer } from '@/lib/services/player-service';
import { RoomServiceError } from '@/lib/services/room-service';
import { updatePlayerSchema } from '@/lib/validation/players';

const uuidSchema = z.string().uuid('Invalid player ID.');

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new RoomServiceError('VALIDATION_ERROR', 'Invalid player ID.', 400);
    }

    const player = await getPlayerById(parsedId.data);
    return NextResponse.json({ player });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    requireAdminAuth(request);
    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new RoomServiceError('VALIDATION_ERROR', 'Invalid player ID.', 400);
    }

    const updates = await parseJsonBody(request, updatePlayerSchema);
    const player = await updatePlayer(parsedId.data, updates);
    return NextResponse.json({ player });
  } catch (err) {
    return handleApiError(err);
  }
}
