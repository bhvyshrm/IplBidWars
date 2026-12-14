import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { getDb, type AppDatabase } from './index';
import { players, type NewPlayerRow, type PlayerRow } from './schema';
import {
  getBasePriceInr,
  getPriceTierFromBasePrice,
  getSetMeta,
  MAIN_SET_CODES,
} from '@/lib/auction-rules';
import { generateDeterministicAvatarConfig } from '@/lib/avatar-system';
import { resolvePlayerValuationMetadata } from '@/lib/player-valuations';
import {
  createPlayerSchema,
  isOfficialBasePriceTier,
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

export interface InvalidSeedRecord {
  index: number;
  playerCode: string | null;
  fullName: string | null;
  errors: string[];
}

export interface SeedFieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface ChangedSeedRecord {
  existingId: string;
  playerCode: string | null;
  fullName: string;
  changes: SeedFieldChange[];
}

export interface NewSeedRecordSummary {
  playerCode: string | null;
  fullName: string;
  setCode: string;
  basePrice: number;
}

export interface PotentialDuplicateReviewItem {
  sourceA: string;
  sourceB: string;
  reason: string;
}

export interface PlayerImportSummary {
  dryRun: boolean;
  aborted: boolean;
  totalInFile: number;
  validRecords: number;
  invalidRecords: InvalidSeedRecord[];
  newRecords: NewSeedRecordSummary[];
  unchangedCount: number;
  changedRecords: ChangedSeedRecord[];
  potentialDuplicatesForReview: PotentialDuplicateReviewItem[];
  inserted: number;
  updated: number;
}

export interface SeedPlayerPoolOptions {
  seedFilePath?: string;
  dryRun?: boolean;
}

function buildValidatedSeedRow(rawItem: unknown): NewPlayerRow {
  const validated = createPlayerSchema.parse(rawItem);
  const normalizedName = normalizePlayerName(validated.fullName);
  const isOverseas = isOverseasNationality(validated.nationality);
  const setCode = validated.setCode ?? 'A';
  const setMeta = getSetMeta(setCode);

  if (!setMeta || setMeta.playerTier === 'Dynamic') {
    throw new Error(`Invalid main-pool setCode "${setCode}".`);
  }
  if (setMeta.primaryRole !== validated.primaryRole) {
    throw new Error(
      `Role mismatch for set "${setCode}": expected ${setMeta.primaryRole}, got ${validated.primaryRole}.`
    );
  }
  if (!isOfficialBasePriceTier(validated.basePrice)) {
    throw new Error(
      `Non-official base price ${validated.basePrice} (expected 2.0, 1.0, or 0.5).`
    );
  }

  const playerTier = validated.playerTier ?? setMeta.playerTier;
  const cappedStatus = validated.cappedStatus ?? 'Capped';
  const avatarConfig = generateDeterministicAvatarConfig({
    playerCode: validated.playerCode ?? null,
    fullName: validated.fullName,
    primaryRole: validated.primaryRole,
    playerTier,
    isOverseas,
    cappedStatus,
  });
  const valuation = resolvePlayerValuationMetadata({
    playerCode: validated.playerCode ?? null,
    fullName: validated.fullName,
    setCode,
    primaryRole: validated.primaryRole,
    basePriceCrores: validated.basePrice,
    isOverseas,
    isCapped: cappedStatus === 'Capped',
  });

  return {
    playerCode: validated.playerCode ?? null,
    fullName: validated.fullName,
    normalizedName,
    setCode,
    setCategory: validated.setCategory ?? setMeta.category,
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
    auctionTier: valuation.auctionTier,
    playerRating: valuation.playerRating,
    reputationScore: valuation.reputationScore,
    battingImpact: valuation.battingImpact,
    bowlingImpact: valuation.bowlingImpact,
    allRoundValue: valuation.allRoundValue,
    consistencyScore: valuation.consistencyScore,
    roleScarcity: valuation.roleScarcity,
    expectedAuctionValue: valuation.expectedAuctionValue.toFixed(2),
    minimumCompetitiveValue: valuation.minimumCompetitiveValue.toFixed(2),
    maximumCompetitiveValue: valuation.maximumCompetitiveValue.toFixed(2),
    isAvailable: validated.isAvailable ?? true,
  };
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
    const row = buildValidatedSeedRow(parsed[i]);
    if (seenNames.has(row.normalizedName)) {
      throw new Error(
        `Duplicate player entry in seed file at index ${i}: "${row.fullName}"`
      );
    }
    seenNames.add(row.normalizedName);

    if (row.playerCode) {
      if (seenCodes.has(row.playerCode)) {
        throw new Error(
          `Duplicate playerCode in seed file at index ${i}: "${row.playerCode}"`
        );
      }
      seenCodes.add(row.playerCode);
    }

    rows.push(row);
  }

  return rows;
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = j - 1;
    dp[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const temp = dp[i];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[a.length];
}

function detectPotentialDuplicatesForReview(
  seedRows: NewPlayerRow[],
  existingPlayers: PlayerRow[]
): PotentialDuplicateReviewItem[] {
  const findings: PotentialDuplicateReviewItem[] = [];
  const seenPairs = new Set<string>();

  const seedCodes = new Set(
    seedRows.map((r) => r.playerCode).filter((c): c is string => Boolean(c))
  );
  const seedNames = new Set(seedRows.map((r) => r.normalizedName));

  // Flag non-seed DB records whose normalized name closely resembles a seed player
  const nonSeedDbRows = existingPlayers.filter(
    (p) =>
      (!p.playerCode || !seedCodes.has(p.playerCode)) &&
      !seedNames.has(p.normalizedName)
  );

  for (const dbRow of nonSeedDbRows) {
    for (const seedRow of seedRows) {
      const dist = levenshteinDistance(
        dbRow.normalizedName,
        seedRow.normalizedName
      );
      if (dist > 0 && dist <= 2) {
        const pairKey = [dbRow.id, seedRow.normalizedName].sort().join('|');
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          findings.push({
            sourceA: `DB:${dbRow.playerCode ?? dbRow.id} (${dbRow.fullName})`,
            sourceB: `SEED:${seedRow.playerCode ?? seedRow.fullName} (${seedRow.fullName})`,
            reason: `Similar normalized name (edit distance ${dist}); manual review recommended before any cleanup.`,
          });
        }
      }
    }
  }

  return findings;
}

function computeChangedFields(
  match: PlayerRow,
  row: NewPlayerRow
): SeedFieldChange[] {
  const changes: SeedFieldChange[] = [];

  const compare = (field: string, fromVal: unknown, toVal: unknown) => {
    if (fromVal !== toVal) {
      changes.push({ field, from: fromVal, to: toVal });
    }
  };

  compare('playerCode', match.playerCode ?? null, row.playerCode ?? null);
  compare('fullName', match.fullName, row.fullName);
  compare('setCode', match.setCode, row.setCode);
  compare('setCategory', match.setCategory, row.setCategory);
  compare('playerTier', match.playerTier, row.playerTier);
  compare('nationality', match.nationality, row.nationality);
  compare('isOverseas', match.isOverseas, row.isOverseas);
  compare('primaryRole', match.primaryRole, row.primaryRole);
  compare('battingStyle', match.battingStyle, row.battingStyle);
  compare('bowlingStyle', match.bowlingStyle ?? null, row.bowlingStyle ?? null);
  compare('cappedStatus', match.cappedStatus, row.cappedStatus);
  compare('basePrice', Number(match.basePrice), Number(row.basePrice));
  compare('basePriceInr', match.basePriceInr, row.basePriceInr);
  compare('priceTier', match.priceTier, row.priceTier);
  compare('pricingReason', match.pricingReason, row.pricingReason);
  compare('avatarId', match.avatarId, row.avatarId);
  compare('auctionTier', match.auctionTier, row.auctionTier);
  compare('playerRating', match.playerRating, row.playerRating);
  compare('reputationScore', match.reputationScore, row.reputationScore);
  compare('battingImpact', match.battingImpact, row.battingImpact);
  compare('bowlingImpact', match.bowlingImpact, row.bowlingImpact);
  compare('allRoundValue', match.allRoundValue, row.allRoundValue);
  compare('consistencyScore', match.consistencyScore, row.consistencyScore);
  compare('roleScarcity', match.roleScarcity, row.roleScarcity);
  compare(
    'expectedAuctionValue',
    Number(match.expectedAuctionValue),
    Number(row.expectedAuctionValue)
  );
  compare(
    'minimumCompetitiveValue',
    Number(match.minimumCompetitiveValue),
    Number(row.minimumCompetitiveValue)
  );
  compare(
    'maximumCompetitiveValue',
    Number(match.maximumCompetitiveValue),
    Number(row.maximumCompetitiveValue)
  );

  return changes;
}

/**
 * Validates the seed file against all catalog integrity rules and compares it
 * against existing database rows without mutating any data.
 */
export async function analyzeSeedImport(
  db: AppDatabase = getDb(),
  seedFilePath: string = DEFAULT_SEED_PATH
): Promise<{
  summary: PlayerImportSummary;
  toInsert: NewPlayerRow[];
  toUpdate: { existingId: string; row: NewPlayerRow; changes: SeedFieldChange[] }[];
}> {
  const rawJson = fs.readFileSync(seedFilePath, 'utf8');
  const parsed = JSON.parse(rawJson) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('Seed file must contain a JSON array of players.');
  }

  const invalidRecords: InvalidSeedRecord[] = [];
  const validRows: NewPlayerRow[] = [];
  const seenNames = new Map<string, number>();
  const seenCodes = new Map<string, number>();

  for (let i = 0; i < parsed.length; i++) {
    const rawObj =
      parsed[i] && typeof parsed[i] === 'object'
        ? (parsed[i] as Record<string, unknown>)
        : {};
    const rawCode =
      typeof rawObj.playerCode === 'string' ? rawObj.playerCode : null;
    const rawName =
      typeof rawObj.fullName === 'string' ? rawObj.fullName : null;

    try {
      const row = buildValidatedSeedRow(parsed[i]);
      const errors: string[] = [];

      if (seenNames.has(row.normalizedName)) {
        errors.push(
          `Duplicate normalizedName "${row.normalizedName}" (already seen at index ${seenNames.get(
            row.normalizedName
          )}).`
        );
      } else {
        seenNames.set(row.normalizedName, i);
      }

      if (row.playerCode) {
        if (seenCodes.has(row.playerCode)) {
          errors.push(
            `Duplicate playerCode "${row.playerCode}" (already seen at index ${seenCodes.get(
              row.playerCode
            )}).`
          );
        } else {
          seenCodes.set(row.playerCode, i);
        }
      }

      if (errors.length > 0) {
        invalidRecords.push({
          index: i,
          playerCode: row.playerCode ?? null,
          fullName: row.fullName,
          errors,
        });
      } else {
        validRows.push(row);
      }
    } catch (err) {
      invalidRecords.push({
        index: i,
        playerCode: rawCode,
        fullName: rawName,
        errors: [err instanceof Error ? err.message : 'Invalid seed record.'],
      });
    }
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
  const newRecords: NewSeedRecordSummary[] = [];
  const toUpdate: {
    existingId: string;
    row: NewPlayerRow;
    changes: SeedFieldChange[];
  }[] = [];
  const changedRecords: ChangedSeedRecord[] = [];
  let unchangedCount = 0;

  for (let i = 0; i < validRows.length; i++) {
    const row = validRows[i];
    const codeMatch = row.playerCode ? byCode.get(row.playerCode) : undefined;
    const nameMatch = byNormName.get(row.normalizedName);

    if (codeMatch && nameMatch && codeMatch.id !== nameMatch.id) {
      invalidRecords.push({
        index: i,
        playerCode: row.playerCode ?? null,
        fullName: row.fullName,
        errors: [
          `Identifier conflict: playerCode "${row.playerCode}" belongs to "${codeMatch.fullName}" while name matches "${nameMatch.fullName}".`,
        ],
      });
      continue;
    }

    const match = codeMatch ?? nameMatch;
    if (!match) {
      toInsert.push(row);
      newRecords.push({
        playerCode: row.playerCode ?? null,
        fullName: row.fullName,
        setCode: row.setCode ?? 'A',
        basePrice: Number(row.basePrice),
      });
      continue;
    }

    const changes = computeChangedFields(match, row);
    if (changes.length > 0) {
      toUpdate.push({ existingId: match.id, row, changes });
      changedRecords.push({
        existingId: match.id,
        playerCode: row.playerCode ?? null,
        fullName: row.fullName,
        changes,
      });
    } else {
      unchangedCount++;
    }
  }

  const potentialDuplicatesForReview = detectPotentialDuplicatesForReview(
    validRows,
    existingPlayers
  );

  return {
    summary: {
      dryRun: true,
      aborted: invalidRecords.length > 0,
      totalInFile: parsed.length,
      validRecords: validRows.length,
      invalidRecords,
      newRecords,
      unchangedCount,
      changedRecords,
      potentialDuplicatesForReview,
      inserted: 0,
      updated: 0,
    },
    toInsert,
    toUpdate,
  };
}

/**
 * Idempotently imports and synchronizes the 300-player official catalog.
 * - Supports `dryRun: true` to validate & diff without writing.
 * - Matches existing rows by player_code or normalized_name so existing UUIDs and
 *   auction_players foreign keys are preserved without creating duplicates.
 * - Executes inserts/updates atomically inside a database transaction.
 * - Never resets existing auction rooms, sessions, or completed auction records.
 */
export async function seedPlayerPool(
  db: AppDatabase = getDb(),
  seedFilePathOrOptions: string | SeedPlayerPoolOptions = DEFAULT_SEED_PATH,
  extraOptions?: SeedPlayerPoolOptions
): Promise<PlayerImportSummary> {
  const seedFilePath =
    typeof seedFilePathOrOptions === 'string'
      ? seedFilePathOrOptions
      : seedFilePathOrOptions.seedFilePath ?? DEFAULT_SEED_PATH;
  const dryRun =
    typeof seedFilePathOrOptions === 'object'
      ? Boolean(seedFilePathOrOptions.dryRun)
      : Boolean(extraOptions?.dryRun);

  const plan = await analyzeSeedImport(db, seedFilePath);
  if (dryRun) {
    return plan.summary;
  }

  if (plan.summary.invalidRecords.length > 0) {
    throw new Error(
      `[db:seed] Aborted player import due to ${plan.summary.invalidRecords.length} invalid record(s): ${plan.summary.invalidRecords[0].errors.join(
        '; '
      )}`
    );
  }

  if (plan.toInsert.length === 0 && plan.toUpdate.length === 0) {
    return {
      ...plan.summary,
      dryRun: false,
      aborted: false,
      inserted: 0,
      updated: 0,
    };
  }

  const result = await db.transaction(async (tx) => {
    let updated = 0;
    for (const item of plan.toUpdate) {
      const { row, existingId } = item;
      await tx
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
          auctionTier: row.auctionTier,
          playerRating: row.playerRating,
          reputationScore: row.reputationScore,
          battingImpact: row.battingImpact,
          bowlingImpact: row.bowlingImpact,
          allRoundValue: row.allRoundValue,
          consistencyScore: row.consistencyScore,
          roleScarcity: row.roleScarcity,
          expectedAuctionValue: row.expectedAuctionValue,
          minimumCompetitiveValue: row.minimumCompetitiveValue,
          maximumCompetitiveValue: row.maximumCompetitiveValue,
          updatedAt: new Date(),
        })
        .where(eq(players.id, existingId));
      updated++;
    }

    let inserted = 0;
    if (plan.toInsert.length > 0) {
      const insertedRows = await tx
        .insert(players)
        .values(plan.toInsert)
        .onConflictDoNothing({ target: players.normalizedName })
        .returning({ id: players.id });
      inserted = insertedRows.length;
    }

    return { inserted, updated };
  });

  return {
    ...plan.summary,
    dryRun: false,
    aborted: false,
    inserted: result.inserted,
    updated: result.updated,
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

// Allow direct CLI execution: `npm run db:seed` or `npm run db:seed:dry-run`
const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('seed-players');

if (isDirectExecution) {
  for (const envFile of ['.env.local', '.env']) {
    const fullPath = path.resolve(process.cwd(), envFile);
    if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
      process.loadEnvFile(fullPath);
    }
  }

  const isDryRun = process.argv.includes('--dry-run');
  const branchName = process.env.NEON_BRANCH?.trim().toLowerCase();
  const allowProductionSeed =
    process.env.ALLOW_PRODUCTION_SEED === 'true' ||
    process.argv.includes('--allow-production');

  if (!isDryRun && branchName === 'production' && !allowProductionSeed) {
    console.error(
      '[db:seed] Refusing to seed against NEON_BRANCH=production without explicit confirmation (ALLOW_PRODUCTION_SEED=true or --allow-production). Use --dry-run for non-destructive verification.'
    );
    process.exit(1);
  }

  seedPlayerPool(undefined, { dryRun: isDryRun })
    .then(async (res) => {
      const report = await validateSeededPlayerPool();
      console.log(
        `[db:seed] mode=${isDryRun ? 'DRY_RUN' : 'APPLY'} totalInFile=${res.totalInFile} valid=${res.validRecords} invalid=${res.invalidRecords.length} new=${res.newRecords.length} unchanged=${res.unchangedCount} changed=${res.changedRecords.length} inserted=${res.inserted} updated=${res.updated} duplicatesForReview=${res.potentialDuplicatesForReview.length}`
      );
      console.log('[db:seed] Import summary:', JSON.stringify(res, null, 2));
      console.log('[db:seed] Validation report:', JSON.stringify(report, null, 2));
      process.exit(!res.aborted && report.isValid ? 0 : 1);
    })
    .catch((err) => {
      console.error(
        '[db:seed] Failed to seed players:',
        err instanceof Error ? err.message : 'Unknown error'
      );
      process.exit(1);
    });
}
