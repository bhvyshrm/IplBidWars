import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAuth } from '@/lib/auth/admin-auth';
import { handleApiError, parseJsonBody } from '@/lib/api/route-helpers';
import { RoomServiceError } from '@/lib/services/room-service';
import {
  getAdminOperationsOverview,
  updateFeedbackStatus,
} from '@/lib/services/operations-service';

export const dynamic = 'force-dynamic';

const triageFeedbackSchema = z.object({
  feedbackId: z.string().uuid('Invalid feedback ID.'),
  status: z.enum(['new', 'reviewed', 'resolved']),
});

export async function GET(request: NextRequest) {
  try {
    requireAdminAuth(request);
    const overview = await getAdminOperationsOverview();
    return NextResponse.json(overview);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    requireAdminAuth(request);
    const { feedbackId, status } = await parseJsonBody(
      request,
      triageFeedbackSchema
    );
    const updated = await updateFeedbackStatus(feedbackId, status);
    if (!updated) {
      throw new RoomServiceError(
        'FEEDBACK_NOT_FOUND',
        'Feedback record not found.',
        404
      );
    }
    return NextResponse.json({ ok: true, feedback: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
