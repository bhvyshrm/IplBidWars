import fs from 'node:fs';
import path from 'node:path';
import { runDatabaseDiagnostics } from '@/lib/services/db-readiness';

for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(fullPath);
  }
}

runDatabaseDiagnostics()
  .then((report) => {
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.ok ? 0 : 1);
  })
  .catch((err) => {
    console.error(
      '[db:check] Diagnostics check failed:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    process.exit(1);
  });
