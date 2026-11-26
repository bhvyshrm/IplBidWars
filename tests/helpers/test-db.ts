import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '@/db/schema';
import { setTestDatabase, type AppDatabase } from '@/db';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'drizzle/0000_init_rooms_participants.sql'
);

export async function setupTestDatabase(): Promise<{
  pglite: PGlite;
  cleanup: () => Promise<void>;
}> {
  const pglite = new PGlite();
  const migrationSql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  const statements = migrationSql
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    await pglite.exec(stmt);
  }

  const db = drizzle(pglite, { schema }) as unknown as AppDatabase;
  setTestDatabase(db);

  return {
    pglite,
    cleanup: async () => {
      setTestDatabase(null);
      await pglite.close();
    },
  };
}
