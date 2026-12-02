import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';
import { handleApiError, parseJsonBody } from '@/lib/api/route-helpers';
import { submitUserFeedback } from '@/lib/services/operations-service';

const submitFeedbackSchema = z.object({
  category: z.enum([
    'gameplay_bug',
    'auction_error',
    'ui_problem',
    'ai_behaviour',
    'suggestion',
    'general',
  ]),
  description: z
    .string()
    .trim()
    .min(6, 'Please enter at least 6 characters describing your feedback.')
    .max(1500, 'Feedback description must be at most 1500 characters.'),
  roomCode: z.string().trim().max(12).optional().nullable(),
  gameMode: z.enum(['multiplayer', 'single_player', 'demo']).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    enforceRequestRateLimit(request, 'submit-feedback', 10, 60_000);
    const body = await parseJsonBody(request, submitFeedbackSchema);
    const created = await submitUserFeedback(body);

    return NextResponse.json(
      {
        ok: true,
        feedbackId: created.id,
        createdAt: created.createdAt,
        message: 'Thank you! Your feedback has been recorded for review.',
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
