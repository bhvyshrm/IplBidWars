import { z } from 'zod';
import type { PlayerCategoryRole } from '@/db/schema';

export const PLAYER_ROLES: readonly PlayerCategoryRole[] = [
  'Batter',
  'Bowler',
  'All-rounder',
  'Wicketkeeper',
] as const;

export const STANDARD_BASE_PRICE_TIERS = [2.0, 1.5, 1.0, 0.75, 0.5, 0.3] as const;

export function cleanPlayerText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function normalizePlayerName(name: string): string {
  return cleanPlayerText(name).toLowerCase();
}

export function isOverseasNationality(nationality: string): boolean {
  return cleanPlayerText(nationality).toLowerCase() !== 'india';
}

const optionalNullableString = (maxLen: number) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const cleaned = cleanPlayerText(val);
      return cleaned.length > 0 ? cleaned : null;
    })
    .refine((val) => val === null || val.length <= maxLen, {
      message: `Must be at most ${maxLen} characters.`,
    })
    .optional();

const optionalProfileImageUrl = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (val) => {
      if (val === null) return true;
      if (val.length > 500) return false;
      return (
        val.startsWith('https://') ||
        val.startsWith('http://') ||
        val.startsWith('/')
      );
    },
    {
      message: 'Profile image URL must start with https://, http://, or /.',
    }
  )
  .optional();

export const verifiedPlayerStatsSchema = z
  .object({
    matches: z.number().int().min(0).optional(),
    runs: z.number().int().min(0).optional(),
    strikeRate: z.number().min(0).optional(),
    average: z.number().min(0).optional(),
    hundreds: z.number().int().min(0).optional(),
    fifties: z.number().int().min(0).optional(),
    wickets: z.number().int().min(0).optional(),
    economy: z.number().min(0).optional(),
    bestFigures: z.string().max(20).optional(),
    catches: z.number().int().min(0).optional(),
    stumpings: z.number().int().min(0).optional(),
    source: z.string().max(120).optional(),
    verifiedAt: z.string().max(60).optional(),
  })
  .nullable()
  .optional();

export const createPlayerSchema = z.object({
  fullName: z
    .string()
    .transform(cleanPlayerText)
    .pipe(
      z
        .string()
        .min(2, 'Full name must be at least 2 characters.')
        .max(120, 'Full name must be at most 120 characters.')
    ),
  nationality: z
    .string()
    .transform(cleanPlayerText)
    .pipe(
      z
        .string()
        .min(2, 'Nationality must be at least 2 characters.')
        .max(80, 'Nationality must be at most 80 characters.')
    ),
  age: z
    .union([z.coerce.number().int().min(14).max(55), z.null(), z.undefined()])
    .transform((v) => (v === undefined ? null : v))
    .optional(),
  primaryRole: z.enum(PLAYER_ROLES, {
    message: 'Primary role must be Batter, Bowler, All-rounder, or Wicketkeeper.',
  }),
  battingStyle: z
    .string()
    .transform(cleanPlayerText)
    .pipe(
      z
        .string()
        .min(2, 'Batting style is required.')
        .max(80, 'Batting style must be at most 80 characters.')
    ),
  bowlingStyle: optionalNullableString(80),
  basePrice: z.coerce
    .number()
    .positive('Base price must be greater than 0.')
    .max(50, 'Base price cannot exceed ₹50.00 Cr.'),
  previousFranchise: optionalNullableString(80),
  profileImageUrl: optionalProfileImageUrl,
  stats: verifiedPlayerStatsSchema
    .transform((v) => (v === undefined ? null : v))
    .optional(),
  isAvailable: z.boolean().default(true),
});

export const updatePlayerSchema = z
  .object({
    fullName: z
      .string()
      .transform(cleanPlayerText)
      .pipe(z.string().min(2).max(120))
      .optional(),
    nationality: z
      .string()
      .transform(cleanPlayerText)
      .pipe(z.string().min(2).max(80))
      .optional(),
    age: z
      .union([z.coerce.number().int().min(14).max(55), z.null()])
      .optional(),
    primaryRole: z.enum(PLAYER_ROLES).optional(),
    battingStyle: z
      .string()
      .transform(cleanPlayerText)
      .pipe(z.string().min(2).max(80))
      .optional(),
    bowlingStyle: optionalNullableString(80).optional(),
    basePrice: z.coerce.number().positive().max(50).optional(),
    previousFranchise: optionalNullableString(80).optional(),
    profileImageUrl: optionalProfileImageUrl.optional(),
    stats: verifiedPlayerStatsSchema,
    isAvailable: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided to update.',
  });

export const playerAvailabilitySchema = z.object({
  isAvailable: z.boolean(),
});

export const playerFilterSchema = z.object({
  search: z.string().trim().max(120).optional(),
  nationality: z.string().trim().max(80).optional(),
  role: z.enum(PLAYER_ROLES).optional(),
  availableOnly: z.boolean().optional(),
});

export type CreatePlayerInput = z.infer<typeof createPlayerSchema>;
export type UpdatePlayerInput = z.infer<typeof updatePlayerSchema>;
export type PlayerFilterInput = z.infer<typeof playerFilterSchema>;
