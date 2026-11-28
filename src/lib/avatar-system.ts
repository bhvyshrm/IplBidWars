/**
 * Deterministic, original cartoon cricket-player avatar configuration generator.
 * Produces stable visual identities for every player without scraping photos or using copyrighted assets.
 */

export type AvatarPoseRole = 'Batter' | 'Bowler' | 'Spinner' | 'All-rounder' | 'Wicketkeeper';

export interface CartoonAvatarConfig {
  avatarId: string;
  poseRole: AvatarPoseRole;
  skinTone: string;
  skinShadow: string;
  hairStyle: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  hairColor: string;
  facialHair: 'none' | 'stubble' | 'short-beard' | 'full-beard' | 'mustache';
  expression: 'confident' | 'focused' | 'fierce' | 'calm';
  jerseyStyle: 0 | 1 | 2 | 3;
  jerseyPrimary: string;
  jerseySecondary: string;
  jerseyAccent: string;
  jerseyNumber: string;
  headgear: 'helmet' | 'cap' | 'headband' | 'none';
  tierBadge: 'IND' | 'IND-A' | 'OS';
  isCapped: boolean;
}

const SKIN_PALETTE = [
  { tone: '#F6D1AE', shadow: '#D9A77D' },
  { tone: '#E5B280', shadow: '#C28A55' },
  { tone: '#D2945B', shadow: '#AA6E39' },
  { tone: '#B97843', shadow: '#8F5627' },
  { tone: '#9C5E31', shadow: '#74401B' },
  { tone: '#FBE0C6', shadow: '#DFB692' },
] as const;

const HAIR_COLORS = [
  '#171717',
  '#261A12',
  '#1E293B',
  '#3B2516',
  '#2B2118',
  '#4A3321',
] as const;

const FACIAL_HAIR_OPTIONS: readonly CartoonAvatarConfig['facialHair'][] = [
  'none',
  'stubble',
  'short-beard',
  'full-beard',
  'mustache',
];

const EXPRESSIONS: readonly CartoonAvatarConfig['expression'][] = [
  'confident',
  'focused',
  'fierce',
  'calm',
];

const TIER_PALETTES = {
  Indian: {
    primary: '#0F4C97',
    secondary: '#071B35',
    accent: '#35C5E8',
    badge: 'IND' as const,
  },
  'Indian A': {
    primary: '#0D6E6E',
    secondary: '#062834',
    accent: '#B8F34A',
    badge: 'IND-A' as const,
  },
  Overseas: {
    primary: '#9A2B48',
    secondary: '#1B1028',
    accent: '#FFC94A',
    badge: 'OS' as const,
  },
} as const;

export function fnv1aHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function buildAvatarId(seedKey: string): string {
  const clean = seedKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `cartoon-${clean || 'player'}`;
}

export function normalizePoseRole(role: string): AvatarPoseRole {
  const r = role.toLowerCase();
  if (r.includes('wicket')) return 'Wicketkeeper';
  if (r.includes('spin')) return 'Spinner';
  if (r.includes('bowl')) return 'Bowler';
  if (r.includes('all')) return 'All-rounder';
  return 'Batter';
}

export function generateDeterministicAvatarConfig(params: {
  playerCode?: string | null;
  fullName: string;
  primaryRole: string;
  playerTier?: string | null;
  isOverseas?: boolean;
  cappedStatus?: string | null;
}): CartoonAvatarConfig {
  const seedKey = params.playerCode?.trim() || params.fullName;
  const h1 = fnv1aHash(`${seedKey}:${params.fullName}`);
  const h2 = fnv1aHash(`${params.fullName}:${params.primaryRole}`);
  const h3 = fnv1aHash(`${seedKey}:style:${params.playerTier || ''}`);

  const poseRole = normalizePoseRole(params.primaryRole);
  const skin = SKIN_PALETTE[h1 % SKIN_PALETTE.length];
  const hairColor = HAIR_COLORS[(h1 >>> 4) % HAIR_COLORS.length];
  const hairStyle = ((h2 % 8) as CartoonAvatarConfig['hairStyle']);
  const facialHair = FACIAL_HAIR_OPTIONS[(h2 >>> 3) % FACIAL_HAIR_OPTIONS.length];
  const expression = EXPRESSIONS[(h3 >>> 2) % EXPRESSIONS.length];
  const jerseyStyle = (((h1 + h3) % 4) as CartoonAvatarConfig['jerseyStyle']);

  const tierKey: keyof typeof TIER_PALETTES =
    params.playerTier === 'Indian A'
      ? 'Indian A'
      : params.isOverseas || params.playerTier === 'Overseas'
      ? 'Overseas'
      : 'Indian';

  const palette = TIER_PALETTES[tierKey];

  let headgear: CartoonAvatarConfig['headgear'] = 'none';
  if (poseRole === 'Batter') {
    headgear = h3 % 3 === 0 ? 'cap' : 'helmet';
  } else if (poseRole === 'Wicketkeeper') {
    headgear = h3 % 2 === 0 ? 'helmet' : 'cap';
  } else if (poseRole === 'Bowler' || poseRole === 'Spinner') {
    headgear = h3 % 4 === 0 ? 'headband' : 'none';
  } else {
    headgear = h3 % 3 === 0 ? 'cap' : h3 % 3 === 1 ? 'headband' : 'none';
  }

  const jerseyNumInt = ((h1 >>> 8) % 99) + 1;
  const jerseyNumber = String(jerseyNumInt).padStart(2, '0');

  return {
    avatarId: buildAvatarId(seedKey),
    poseRole,
    skinTone: skin.tone,
    skinShadow: skin.shadow,
    hairStyle,
    hairColor,
    facialHair,
    expression,
    jerseyStyle,
    jerseyPrimary: palette.primary,
    jerseySecondary: palette.secondary,
    jerseyAccent: palette.accent,
    jerseyNumber,
    headgear,
    tierBadge: palette.badge,
    isCapped: (params.cappedStatus ?? 'Capped') === 'Capped',
  };
}
