import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '@/db/schema';
import { setTestDatabase, type AppDatabase } from '@/db';
import { seedPlayerPool } from '@/db/seed-players';

const DRIZZLE_DIR = path.resolve(process.cwd(), 'drizzle');

export interface SetupTestDbOptions {
  seedPlayers?: boolean;
}

export async function setupTestDatabase(
  options: SetupTestDbOptions = {}
): Promise<{
  pglite: PGlite;
  db: AppDatabase;
  cleanup: () => Promise<void>;
}> {
  const { seedPlayers = true } = options;
  const pglite = new PGlite();

  const migrationFiles = fs
    .readdirSync(DRIZZLE_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    const migrationSql = fs.readFileSync(
      path.join(DRIZZLE_DIR, file),
      'utf8'
    );
    const statements = migrationSql
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      await pglite.exec(stmt);
    }
  }

  const db = drizzle(pglite, { schema }) as unknown as AppDatabase;
  setTestDatabase(db);

  if (seedPlayers) {
    await seedPlayerPool(db);
  }

  return {
    pglite,
    db,
    cleanup: async () => {
      setTestDatabase(null);
      await pglite.close();
    },
  };
}
