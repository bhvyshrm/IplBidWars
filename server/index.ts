import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRoomSocketServer } from './create-socket-server';

// Load local env files when running standalone without external env injection
for (const envFile of ['.env', '.env.local']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(fullPath);
  }
}

const port = Number(process.env.SOCKET_PORT || process.env.PORT || 4000);
const httpServer = http.createServer();

createRoomSocketServer(httpServer);

httpServer.listen(port, () => {
  console.log(
    `[ipl-bid-wars-socket] Persistent Socket.IO server listening on port ${port}`
  );
});
