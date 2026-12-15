import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { getDb, type AppDatabase } from './index';
import { players } from './schema';
import { resolvePlayerValuationMetadata } from '@/lib/player-valuations';

for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(fullPath);
  }
}

export interface BackfillPlayerValuationsResult {
  totalScanned: number;
  updatedCount: number;
  marqueeCount: number;
  dryRun: boolean;
}

/**
 * Safely enriches ONLY the additive auction-tier, attribute rating, and
 * competitive valuation columns on existing `players` rows matched by UUID.
 * Preserves id, playerCode, setCode, nationality, primaryRole, basePrice,
 * and all auction history records without any delete/truncate/reseed.
 */
export async function backfillExistingPlayerValuations(
  db: AppDatabase = getDb(),
  options: { dryRun?: boolean } = {}
): Promise<BackfillPlayerValuationsResult> {
  const dryRun = Boolean(options.dryRun);
  const existingRows = await db.select().from(players);

  let updatedCount = 0;
  let marqueeCount = 0;

  const updates: Array<{
    id: string;
    patch: ReturnType<typeof resolvePlayerValuationMetadata>;
  }> = [];

  for (const row of existingRows) {
    const patch = resolvePlayerValuationMetadata({
      playerCode: row.playerCode,
      fullName: row.fullName,
      setCode: row.setCode,
      primaryRole: row.primaryRole,
      basePriceCrores: Number(row.basePrice),
      isOverseas: row.isOverseas,
      isCapped: row.isCapped,
    });

    if (patch.auctionTier === 'MARQUEE') {
      marqueeCount++;
    }

    const needsUpdate =
      row.auctionTier !== patch.auctionTier ||
      row.playerRating !== patch.playerRating ||
      row.reputationScore !== patch.reputationScore ||
      row.battingImpact !== patch.battingImpact ||
      row.bowlingImpact !== patch.bowlingImpact ||
      row.allRoundValue !== patch.allRoundValue ||
      row.consistencyScore !== patch.consistencyScore ||
      row.roleScarcity !== patch.roleScarcity ||
      Number(row.expectedAuctionValue) !== patch.expectedAuctionValue ||
      Number(row.minimumCompetitiveValue) !== patch.minimumCompetitiveValue ||
      Number(row.maximumCompetitiveValue) !== patch.maximumCompetitiveValue;

    if (needsUpdate) {
      updates.push({ id: row.id, patch });
    }
  }

  if (!dryRun && updates.length > 0) {
    await db.transaction(async (tx) => {
      for (const item of updates) {
        await tx
          .update(players)
          .set({
            auctionTier: item.patch.auctionTier,
            playerRating: item.patch.playerRating,
            reputationScore: item.patch.reputationScore,
            battingImpact: item.patch.battingImpact,
            bowlingImpact: item.patch.bowlingImpact,
            allRoundValue: item.patch.allRoundValue,
            consistencyScore: item.patch.consistencyScore,
            roleScarcity: item.patch.roleScarcity,
            expectedAuctionValue: item.patch.expectedAuctionValue.toFixed(2),
            minimumCompetitiveValue: item.patch.minimumCompetitiveValue.toFixed(2),
            maximumCompetitiveValue: item.patch.maximumCompetitiveValue.toFixed(2),
            updatedAt: new Date(),
          })
          .where(eq(players.id, item.id));
        updatedCount++;
      }
    });
  } else {
    updatedCount = updates.length;
  }

  return {
    totalScanned: existingRows.length,
    updatedCount,
    marqueeCount,
    dryRun,
  };
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('backfill-player-valuations');

if (isDirectExecution) {
  const dryRun = process.argv.includes('--dry-run');
  backfillExistingPlayerValuations(getDb(), { dryRun })
    .then((summary) => {
      console.log(JSON.stringify(summary, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
