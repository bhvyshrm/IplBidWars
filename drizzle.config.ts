import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'drizzle-kit';

for (const envFile of ['.env', '.env.local']) {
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
    url:
      process.env.DATABASE_URL?.trim() ||
      'postgresql://postgres:postgres@localhost:5432/ipl_bid_wars',
  },
  verbose: true,
  strict: true,
});
