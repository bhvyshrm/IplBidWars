import fs from 'node:fs';
import path from 'node:path';
import { validateDatabaseReadiness } from '@/lib/services/db-readiness';

for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(fullPath);
  }
}

validateDatabaseReadiness(undefined, { forceRefresh: true })
  .then((report) => {
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.ok ? 0 : 1);
  })
  .catch((err) => {
    console.error(
      '[db:check] Readiness check failed:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    process.exit(1);
  });
