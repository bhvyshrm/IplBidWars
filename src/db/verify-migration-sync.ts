import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from './schema';
import { seedPlayerPool } from './seed-players';
import { validateDatabaseReadiness } from '@/lib/services/db-readiness';
import type { AppDatabase } from './index';

const DRIZZLE_DIR = path.resolve(process.cwd(), 'drizzle');

/**
 * Verifies offline that:
 * 1. `drizzle/meta/_journal.json` and `drizzle/*.sql` are 1:1 synchronized.
 * 2. Applying every migration SQL file in order produces the exact schema defined in `src/db/schema.ts`
 *    with zero missing tables, missing columns, type mismatches, missing indexes, constraints, or enums.
 */
async function main(): Promise<void> {
  const journalPath = path.join(DRIZZLE_DIR, 'meta/_journal.json');
  if (!fs.existsSync(journalPath)) {
    throw new Error('Missing drizzle/meta/_journal.json.');
  }

  const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
    entries?: Array<{ idx?: number; tag?: string }>;
  };
  const entries = journal.entries ?? [];
  if (entries.length === 0) {
    throw new Error('drizzle/meta/_journal.json contains zero migration entries.');
  }

  const sqlFiles = fs
    .readdirSync(DRIZZLE_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const expectedFiles = entries.map((e, index) => {
    if (e.idx !== index || typeof e.tag !== 'string') {
      throw new Error(
        `Invalid journal entry at position ${index}: ${JSON.stringify(e)}`
      );
    }
    const file = `${e.tag}.sql`;
    if (!fs.existsSync(path.join(DRIZZLE_DIR, file))) {
      throw new Error(`Missing migration SQL file for journal tag: ${file}`);
    }
    return file;
  });

  const orphanedSql = sqlFiles.filter((f) => !expectedFiles.includes(f));
  if (orphanedSql.length > 0) {
    throw new Error(
      `Orphaned SQL migration file(s) not listed in _journal.json: ${orphanedSql.join(', ')}`
    );
  }

  const pglite = new PGlite();
  try {
    for (const file of expectedFiles) {
      const sqlContent = fs.readFileSync(path.join(DRIZZLE_DIR, file), 'utf8');
      const statements = sqlContent
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const stmt of statements) {
        await pglite.exec(stmt);
      }
    }

    const db = drizzle(pglite, { schema }) as unknown as AppDatabase;
    await seedPlayerPool(db);

    const report = await validateDatabaseReadiness(db, { forceRefresh: true });
    if (!report.ok || !report.schemaReady) {
      throw new Error(
        `Migration-to-schema drift detected: ${report.message} (missingTables=${JSON.stringify(
          report.missingTables
        )}, missingColumns=${JSON.stringify(
          report.missingColumns
        )}, typeMismatches=${JSON.stringify(report.columnTypeMismatches)})`
      );
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          journalCount: entries.length,
          sqlCount: sqlFiles.length,
          schemaReady: report.schemaReady,
          playersCount: report.playersCount,
          message:
            'Drizzle migrations and src/db/schema.ts are 100% synchronized.',
        },
        null,
        2
      )
    );
  } finally {
    await pglite.close();
  }
}

main().catch((err) => {
  console.error(
    '[db:verify:migrations] Verification failed:',
    err instanceof Error ? err.message : 'Unknown error'
  );
  process.exit(1);
});
