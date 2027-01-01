import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { configurePersistentDbPool } from '@/db';
import {
  createRoomSocketServer,
  validateSocketStartupEnv,
} from './create-socket-server';

// Load local env files when running standalone without external env injection.
// Precedence: already-set process.env > .env.local > .env (loadEnvFile never overrides existing keys).
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(fullPath);
  }
}

const envCheck = validateSocketStartupEnv(process.env);
for (const warning of envCheck.warnings) {
  console.warn(`[ipl-bid-wars-socket] WARNING: ${warning}`);
}
if (!envCheck.ok) {
  console.error(
    `[ipl-bid-wars-socket] Startup aborted: missing or invalid required production env var(s): ${envCheck.missingOrInvalid.join(', ')}`
  );
  process.exit(1);
}

configurePersistentDbPool();

const port = Number(process.env.SOCKET_PORT || process.env.PORT || 4000);
const httpServer = http.createServer();

const io = createRoomSocketServer(httpServer, { bootstrapOnStart: true });

httpServer.listen(port, () => {
  console.log(
    `[ipl-bid-wars-socket] Persistent Socket.IO server listening on port ${port}`
  );
});

let shuttingDown = false;
function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(
    `[ipl-bid-wars-socket] Received ${signal}; shutting down gracefully...`
  );

  const forceExitTimer = setTimeout(() => {
    console.error('[ipl-bid-wars-socket] Forced exit after shutdown timeout.');
    process.exit(1);
  }, 5000);
  forceExitTimer.unref?.();

  io.disconnectSockets(true);
  io.close(() => {
    clearTimeout(forceExitTimer);
    if (!httpServer.listening) {
      process.exit(0);
    }
    httpServer.close(() => process.exit(0));
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
