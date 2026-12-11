import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'drizzle-kit';

for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(fullPath);
  }
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    // Prefer direct (unpooled) connection string for Drizzle schema migrations/pushes
    url:
      process.env.DATABASE_URL_UNPOOLED?.trim() ||
      process.env.DATABASE_URL?.trim() ||
      'postgresql://postgres:postgres@localhost:5432/ipl_bid_wars',
  },
  verbose: true,
  strict: true,
});
