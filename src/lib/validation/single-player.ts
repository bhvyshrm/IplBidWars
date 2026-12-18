import { z } from 'zod';
import { displayNameSchema, franchiseIdSchema } from '@/lib/validation/rooms';

export const ALLOWED_AI_OPPONENT_COUNTS = [1, 3, 5, 9] as const;
export type AllowedAiOpponentCount = (typeof ALLOWED_AI_OPPONENT_COUNTS)[number];

export const ALLOWED_AI_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type AiDifficultyOption = (typeof ALLOWED_AI_DIFFICULTIES)[number];

export const createSinglePlayerSessionSchema = z.object({
  playerName: displayNameSchema.default('Captain'),
  franchiseId: franchiseIdSchema,
  aiOpponentCount: z.coerce
    .number()
    .int('AI opponent count must be a whole number.')
    .refine(
      (n): n is AllowedAiOpponentCount =>
        (ALLOWED_AI_OPPONENT_COUNTS as readonly number[]).includes(n),
      {
        message: 'Choose 1, 3, 5, or 9 AI opponents.',
      }
    ),
  difficulty: z.enum(ALLOWED_AI_DIFFICULTIES, {
    message: 'Choose a valid difficulty: easy, medium, or hard.',
  }),
  rulesAcknowledged: z.literal(true, {
    message: 'You must review and acknowledge the auction rules before starting.',
  }),
  initialSetCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(1)
    .max(2)
    .optional(),
  requirePoolIntro: z.boolean().optional(),
});

export const singlePlayerBidSchema = z.object({
  expectedAmount: z.coerce.number().positive().optional(),
  requestId: z.string().trim().min(4).max(80).optional(),
  compact: z.boolean().optional(),
});

export const singlePlayerPauseSchema = z.object({
  paused: z.boolean(),
});

export const singlePlayerEnterSetSchema = z.object({
  setCode: z.string().trim().min(1).max(4),
  requirePoolIntro: z.boolean().optional(),
});

export const singlePlayerAiTickSchema = z.object({
  expectedStateVersion: z.coerce.number().int().positive().optional(),
});

export type CreateSinglePlayerSessionInput = z.infer<
  typeof createSinglePlayerSessionSchema
>;
