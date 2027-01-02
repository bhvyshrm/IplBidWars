import { z } from 'zod';
import {
  DEFAULT_MAX_SQUAD_SIZE,
  INITIAL_PURSE_CRORES,
} from '@/lib/auction-rules';
import { normalizeFranchiseId, VALID_FRANCHISE_IDS } from '@/lib/franchises';

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase().replace(/^#/, '');
}

/**
 * Uniqueness key for usernames within a room:
 * trims, lowercases, and strips separators so lookalikes (e.g. "Virat 18" vs "virat_18") collide.
 */
export function normalizeDisplayName(name: string): string {
  return name.trim().replace(/[\s_.-]+/g, '').toLowerCase();
}

export function cleanDisplayName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export const displayNameSchema = z
  .string()
  .transform(cleanDisplayName)
  .pipe(
    z
      .string()
      .min(2, 'Username must be at least 2 characters.')
      .max(30, 'Username must be at most 30 characters.')
      .regex(
        /^[a-zA-Z0-9 _.-]+$/,
        'Username may only contain letters, numbers, spaces, underscores, dots, and hyphens.'
      )
      .refine((val) => /[a-zA-Z0-9]{2,}/.test(val.replace(/[\s_.-]+/g, '')), {
        message: 'Username must contain at least 2 letters or numbers.',
      })
  );

const roomNameSchema = z
  .string()
  .transform((val) => val.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(2, 'Room name must be at least 2 characters.')
      .max(60, 'Room name must be at most 60 characters.')
  );

export const franchiseIdSchema = z
  .string()
  .trim()
  .transform((id) => normalizeFranchiseId(id) ?? id.trim().toLowerCase())
  .refine((id) => VALID_FRANCHISE_IDS.has(id), {
    message: 'Invalid franchise selection.',
  });

export const createRoomSchema = z
  .object({
    hostName: displayNameSchema,
    roomName: roomNameSchema,
    maxParticipants: z.coerce
      .number()
      .int('Maximum participants must be a whole number.')
      .min(2, 'Maximum participants must be between 2 and 10.')
      .max(10, 'Maximum participants must be between 2 and 10.'),
    purse: z.coerce
      .number()
      .int('Virtual purse must be a whole number in Crores.')
      .min(50, 'Virtual purse must be between ₹50 Cr and ₹300 Cr.')
      .max(300, 'Virtual purse must be between ₹50 Cr and ₹300 Cr.')
      .default(INITIAL_PURSE_CRORES),
    minSquad: z.coerce
      .number()
      .int('Minimum squad size must be a whole number.')
      .min(11, 'Minimum squad size must be at least 11.')
      .max(
        DEFAULT_MAX_SQUAD_SIZE - 1,
        `Minimum squad size must be at most ${DEFAULT_MAX_SQUAD_SIZE - 1}.`
      ),
    maxSquad: z.coerce
      .number()
      .int('Maximum squad size must be a whole number.')
      .min(12, 'Maximum squad size must be at least 12.')
      .max(
        DEFAULT_MAX_SQUAD_SIZE,
        `Maximum squad size must be at most ${DEFAULT_MAX_SQUAD_SIZE}.`
      ),
    timerSeconds: z.coerce
      .number()
      .int('Auction timer must be a whole number of seconds.')
      .min(5, 'Auction timer must be between 5 and 120 seconds.')
      .max(120, 'Auction timer must be between 5 and 120 seconds.'),
    bidIncrement: z.coerce
      .number()
      .min(0.1, 'Bid increment must be at least ₹10 L (0.10 Cr).')
      .max(5, 'Bid increment cannot exceed ₹5.00 Cr.'),
    franchiseId: franchiseIdSchema.optional(),
  })
  .refine((data) => data.minSquad < data.maxSquad, {
    message: 'Maximum squad size must be strictly greater than minimum squad size.',
    path: ['maxSquad'],
  });

export const joinRoomSchema = z.object({
  code: z
    .string()
    .transform(normalizeRoomCode)
    .pipe(
      z
        .string()
        .min(4, 'Please enter a valid room code.')
        .max(12, 'Room code is too long.')
        .regex(/^[A-Z0-9]+$/, 'Room code may only contain letters and numbers.')
    ),
  displayName: displayNameSchema,
  franchiseId: franchiseIdSchema.optional(),
});

export const selectFranchiseSchema = z.object({
  franchiseId: franchiseIdSchema,
});

export const toggleReadySchema = z.object({
  isReady: z.boolean().optional(),
});

export const acknowledgeRulesSchema = z.object({
  acknowledged: z.boolean(),
});

export const updateRoomSettingsSchema = z.object({
  name: roomNameSchema.optional(),
  maxParticipants: z.coerce
    .number()
    .int()
    .min(2, 'Maximum participants must be between 2 and 10.')
    .max(10, 'Maximum participants must be between 2 and 10.')
    .optional(),
  purse: z.coerce
    .number()
    .int()
    .min(50, 'Virtual purse must be between ₹50 Cr and ₹300 Cr.')
    .max(300, 'Virtual purse must be between ₹50 Cr and ₹300 Cr.')
    .optional(),
  minSquad: z.coerce
    .number()
    .int()
    .min(11)
    .max(DEFAULT_MAX_SQUAD_SIZE - 1)
    .optional(),
  maxSquad: z.coerce
    .number()
    .int()
    .min(12)
    .max(DEFAULT_MAX_SQUAD_SIZE)
    .optional(),
  timerSeconds: z.coerce.number().int().min(5).max(120).optional(),
  bidIncrement: z.coerce.number().min(0.1).max(5).optional(),
}).refine(
  (data) =>
    data.minSquad === undefined ||
    data.maxSquad === undefined ||
    data.minSquad < data.maxSquad,
  {
    message: 'Maximum squad size must be strictly greater than minimum squad size.',
    path: ['maxSquad'],
  }
);

export const configureAiFillSchema = z
  .object({
    mode: z.enum(['fill_remaining', 'set_count', 'toggle_franchise']),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    aiCount: z.coerce
      .number()
      .int('AI count must be a whole number.')
      .min(0, 'AI count must be between 0 and 10.')
      .max(10, 'AI count must be between 0 and 10.')
      .optional(),
    franchiseId: franchiseIdSchema.optional(),
    enabled: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'set_count' && data.aiCount === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'aiCount is required when mode is set_count.',
        path: ['aiCount'],
      });
    }
    if (data.mode === 'toggle_franchise') {
      if (!data.franchiseId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'franchiseId is required when mode is toggle_franchise.',
          path: ['franchiseId'],
        });
      }
      if (data.enabled === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'enabled is required when mode is toggle_franchise.',
          path: ['enabled'],
        });
      }
    }
  });

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
export type UpdateRoomSettingsInput = z.infer<typeof updateRoomSettingsSchema>;
export type ConfigureAiFillInput = z.infer<typeof configureAiFillSchema>;
