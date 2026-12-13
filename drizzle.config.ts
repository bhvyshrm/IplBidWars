import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'drizzle-kit';

for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(fullPath);
  }
}

const unpooledUrl = process.env.DATABASE_URL_UNPOOLED?.trim() || '';
const pooledUrl = process.env.DATABASE_URL?.trim() || '';
const isDbCommand = process.argv.some((arg) =>
  ['migrate', 'push', 'pull', 'introspect', 'up', 'drop', 'studio'].includes(arg)
);

if (isDbCommand) {
  if (!unpooledUrl && !pooledUrl) {
    throw new Error(
      '[drizzle] Neither DATABASE_URL_UNPOOLED nor DATABASE_URL is set. Configure a direct Neon PostgreSQL connection string before running Drizzle database commands.'
    );
  }
  if (!unpooledUrl && pooledUrl.includes('-pooler')) {
    console.warn(
      '[drizzle] WARNING: DATABASE_URL_UNPOOLED is not set; falling back to a pooled (-pooler) DATABASE_URL. Use a direct (unpooled) connection string for migrations.'
    );
  }
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    // Prefer direct (unpooled) connection string for Drizzle schema migrations/pushes
    url: unpooledUrl || pooledUrl,
  },
  verbose: true,
  strict: true,
});
