import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { getDb, type AppDatabase } from './index';
import { players, type NewPlayerRow } from './schema';
import {
  getBasePriceInr,
  getPriceTierFromBasePrice,
  getSetMeta,
  MAIN_SET_CODES,
} from '@/lib/auction-rules';
import { generateDeterministicAvatarConfig } from '@/lib/avatar-system';
import {
  createPlayerSchema,
  isOverseasNationality,
  normalizePlayerName,
} from '@/lib/validation/players';

const DEFAULT_SEED_PATH = path.resolve(
  process.cwd(),
  'src/db/seeds/players.seed.json'
);

export interface SeedValidationReport {
  totalPlayers: number;
  expectedMainPoolTotal: 300;
  setCounts: Record<string, number>;
  setOPrePopulatedCount: number;
  duplicatePlayerIds: string[];
  duplicateNames: string[];
  invalidBasePrices: string[];
  priceDistribution: Record<string, number>;
  isValid: boolean;
}

export function loadSeedPlayersFromFile(
  seedFilePath: string = DEFAULT_SEED_PATH
): NewPlayerRow[] {
  const rawJson = fs.readFileSync(seedFilePath, 'utf8');
  const parsed = JSON.parse(rawJson) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('Seed file must contain a JSON array of players.');
  }

  const seenNames = new Set<string>();
  const seenCodes = new Set<string>();
  const rows: NewPlayerRow[] = [];

  for (let i = 0; i < parsed.length; i++) {
    const validated = createPlayerSchema.parse(parsed[i]);
    const normalizedName = normalizePlayerName(validated.fullName);
    if (seenNames.has(normalizedName)) {
      throw new Error(
        `Duplicate player entry in seed file at index ${i}: "${validated.fullName}"`
      );
    }
    seenNames.add(normalizedName);

    if (validated.playerCode) {
      if (seenCodes.has(validated.playerCode)) {
        throw new Error(
          `Duplicate playerCode in seed file at index ${i}: "${validated.playerCode}"`
        );
      }
      seenCodes.add(validated.playerCode);
    }

    const isOverseas = isOverseasNationality(validated.nationality);
    const setCode = validated.setCode ?? 'A';
    const setMeta = getSetMeta(setCode);
    const playerTier =
      validated.playerTier ??
      (setMeta && setMeta.playerTier !== 'Dynamic'
        ? setMeta.playerTier
        : isOverseas
        ? 'Overseas'
        : 'Indian');
    const cappedStatus = validated.cappedStatus ?? 'Capped';
    const avatarConfig = generateDeterministicAvatarConfig({
      playerCode: validated.playerCode ?? null,
      fullName: validated.fullName,
      primaryRole: validated.primaryRole,
      playerTier,
      isOverseas,
      cappedStatus,
    });

    rows.push({
      playerCode: validated.playerCode ?? null,
      fullName: validated.fullName,
      normalizedName,
      setCode,
      setCategory: validated.setCategory ?? setMeta?.category ?? 'Indian Batters',
      playerTier,
      nationality: validated.nationality,
      isOverseas,
      age: validated.age ?? null,
      primaryRole: validated.primaryRole,
      battingStyle: validated.battingStyle,
      bowlingStyle: validated.bowlingStyle ?? null,
      cappedStatus,
      isCapped: cappedStatus === 'Capped',
      basePrice: validated.basePrice.toFixed(2),
      basePriceInr: getBasePriceInr(validated.basePrice),
      priceTier:
        validated.priceTier ?? getPriceTierFromBasePrice(validated.basePrice),
      pricingReason: validated.pricingReason ?? '',
      auctionStatus: 'upcoming',
      avatarId: validated.avatarId || avatarConfig.avatarId,
      avatarConfig,
      previousFranchise: validated.previousFranchise ?? null,
      profileImageUrl: validated.profileImageUrl ?? null,
      stats: validated.stats ?? null,
      isAvailable: validated.isAvailable ?? true,
    });
  }

  return rows;
}

/**
 * Idempotently imports and synchronizes the 300-player official catalog.
 * - Matches existing rows by player_code or normalized_name so existing UUIDs and
 *   auction_players foreign keys are preserved without creating duplicates.
 * - Never resets existing auction rooms, sessions, or completed auction records.
 */
export async function seedPlayerPool(
  db: AppDatabase = getDb(),
  seedFilePath: string = DEFAULT_SEED_PATH
): Promise<{ totalInFile: number; inserted: number; updated: number }> {
  const rows = loadSeedPlayersFromFile(seedFilePath);
  if (rows.length === 0) {
    return { totalInFile: 0, inserted: 0, updated: 0 };
  }

  const existingPlayers = await db.select().from(players);
  const byCode = new Map(
    existingPlayers
      .filter((p) => p.playerCode)
      .map((p) => [p.playerCode as string, p])
  );
  const byNormName = new Map(
    existingPlayers.map((p) => [p.normalizedName, p])
  );

  const toInsert: NewPlayerRow[] = [];
  let updated = 0;

  for (const row of rows) {
    const match =
      (row.playerCode ? byCode.get(row.playerCode) : undefined) ??
      byNormName.get(row.normalizedName);

    if (!match) {
      toInsert.push(row);
      continue;
    }

    const needsUpdate =
      match.playerCode !== row.playerCode ||
      match.setCode !== row.setCode ||
      match.setCategory !== row.setCategory ||
      match.playerTier !== row.playerTier ||
      match.nationality !== row.nationality ||
      match.isOverseas !== row.isOverseas ||
      match.primaryRole !== row.primaryRole ||
      match.battingStyle !== row.battingStyle ||
      match.bowlingStyle !== row.bowlingStyle ||
      match.cappedStatus !== row.cappedStatus ||
      Number(match.basePrice) !== Number(row.basePrice) ||
      match.basePriceInr !== row.basePriceInr ||
      match.priceTier !== row.priceTier ||
      match.pricingReason !== row.pricingReason ||
      match.avatarId !== row.avatarId;

    if (needsUpdate) {
      await db
        .update(players)
        .set({
          playerCode: row.playerCode,
          fullName: row.fullName,
          normalizedName: row.normalizedName,
          setCode: row.setCode,
          setCategory: row.setCategory,
          playerTier: row.playerTier,
          nationality: row.nationality,
          isOverseas: row.isOverseas,
          primaryRole: row.primaryRole,
          battingStyle: row.battingStyle,
          bowlingStyle: row.bowlingStyle,
          cappedStatus: row.cappedStatus,
          isCapped: row.isCapped,
          basePrice: row.basePrice,
          basePriceInr: row.basePriceInr,
          priceTier: row.priceTier,
          pricingReason: row.pricingReason,
          avatarId: row.avatarId,
          avatarConfig: row.avatarConfig,
          updatedAt: new Date(),
        })
        .where(eq(players.id, match.id));
      updated++;
    }
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    const insertedRows = await db
      .insert(players)
      .values(toInsert)
      .onConflictDoNothing({ target: players.normalizedName })
      .returning({ id: players.id });
    inserted = insertedRows.length;
  }

  return {
    totalInFile: rows.length,
    inserted,
    updated,
  };
}

export async function validateSeededPlayerPool(
  db: AppDatabase = getDb()
): Promise<SeedValidationReport> {
  const allRows = await db.select().from(players);
  const setCounts: Record<string, number> = {};
  const priceDistribution: Record<string, number> = {
    '₹2 Cr': 0,
    '₹1 Cr': 0,
    '₹50 L': 0,
  };
  const seenCodes = new Set<string>();
  const seenNames = new Set<string>();
  const duplicatePlayerIds: string[] = [];
  const duplicateNames: string[] = [];
  const invalidBasePrices: string[] = [];

  for (const row of allRows) {
    setCounts[row.setCode] = (setCounts[row.setCode] ?? 0) + 1;

    if (row.playerCode) {
      if (seenCodes.has(row.playerCode)) duplicatePlayerIds.push(row.playerCode);
      seenCodes.add(row.playerCode);
    }

    if (seenNames.has(row.normalizedName)) duplicateNames.push(row.fullName);
    seenNames.add(row.normalizedName);

    const bp = Number(row.basePrice);
    if (bp === 2.0) priceDistribution['₹2 Cr']++;
    else if (bp === 1.0) priceDistribution['₹1 Cr']++;
    else if (bp === 0.5) priceDistribution['₹50 L']++;
    else invalidBasePrices.push(`${row.playerCode ?? row.fullName}:${row.basePrice}`);
  }

  const setOPrePopulatedCount = setCounts['O'] ?? 0;
  const setsValid = MAIN_SET_CODES.every((code) => {
    const meta = getSetMeta(code);
    return meta && setCounts[code] === meta.requiredCount;
  });

  const isValid =
    allRows.length === 300 &&
    setsValid &&
    setOPrePopulatedCount === 0 &&
    duplicatePlayerIds.length === 0 &&
    duplicateNames.length === 0 &&
    invalidBasePrices.length === 0;

  return {
    totalPlayers: allRows.length,
    expectedMainPoolTotal: 300,
    setCounts,
    setOPrePopulatedCount,
    duplicatePlayerIds,
    duplicateNames,
    invalidBasePrices,
    priceDistribution,
    isValid,
  };
}

// Allow direct CLI execution: `npm run db:seed`
const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('seed-players');

if (isDirectExecution) {
  for (const envFile of ['.env', '.env.local']) {
    const fullPath = path.resolve(process.cwd(), envFile);
    if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
      process.loadEnvFile(fullPath);
    }
  }

  seedPlayerPool()
    .then(async (res) => {
      const report = await validateSeededPlayerPool();
      console.log(
        `[db:seed] Processed ${res.totalInFile} seed players; inserted ${res.inserted}, updated ${res.updated}.`
      );
      console.log('[db:seed] Validation report:', JSON.stringify(report, null, 2));
      process.exit(report.isValid ? 0 : 1);
    })
    .catch((err) => {
      console.error(
        '[db:seed] Failed to seed players:',
        err instanceof Error ? err.message : 'Unknown error'
      );
      process.exit(1);
    });
}
