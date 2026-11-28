import fs from 'node:fs';
import path from 'node:path';
import { getDb, type AppDatabase } from './index';
import { players, type NewPlayerRow } from './schema';
import {
  createPlayerSchema,
  isOverseasNationality,
  normalizePlayerName,
} from '@/lib/validation/players';

const DEFAULT_SEED_PATH = path.resolve(
  process.cwd(),
  'src/db/seeds/players.seed.json'
);

export function loadSeedPlayersFromFile(
  seedFilePath: string = DEFAULT_SEED_PATH
): NewPlayerRow[] {
  const rawJson = fs.readFileSync(seedFilePath, 'utf8');
  const parsed = JSON.parse(rawJson) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('Seed file must contain a JSON array of players.');
  }

  const seenNames = new Set<string>();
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

    rows.push({
      fullName: validated.fullName,
      normalizedName,
      nationality: validated.nationality,
      isOverseas: isOverseasNationality(validated.nationality),
      age: validated.age ?? null,
      primaryRole: validated.primaryRole,
      battingStyle: validated.battingStyle,
      bowlingStyle: validated.bowlingStyle ?? null,
      basePrice: validated.basePrice.toFixed(2),
      previousFranchise: validated.previousFranchise ?? null,
      profileImageUrl: validated.profileImageUrl ?? null,
      stats: validated.stats ?? null,
      isAvailable: validated.isAvailable ?? true,
    });
  }

  return rows;
}

/**
 * Idempotently inserts players from the external JSON seed file into `players`.
 * Existing rows (matched by normalized_name) are left untouched.
 */
export async function seedPlayerPool(
  db: AppDatabase = getDb(),
  seedFilePath: string = DEFAULT_SEED_PATH
): Promise<{ totalInFile: number; inserted: number }> {
  const rows = loadSeedPlayersFromFile(seedFilePath);
  if (rows.length === 0) {
    return { totalInFile: 0, inserted: 0 };
  }

  const insertedRows = await db
    .insert(players)
    .values(rows)
    .onConflictDoNothing({ target: players.normalizedName })
    .returning({ id: players.id });

  return {
    totalInFile: rows.length,
    inserted: insertedRows.length,
  };
}

// Allow direct CLI execution: `npm run db:seed`
const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('seed-players');

if (isDirectExecution) {
  seedPlayerPool()
    .then((res) => {
      console.log(
        `[db:seed] Processed ${res.totalInFile} seed players; inserted ${res.inserted} new records.`
      );
      process.exit(0);
    })
    .catch((err) => {
      console.error('[db:seed] Failed to seed players:', err);
      process.exit(1);
    });
}
