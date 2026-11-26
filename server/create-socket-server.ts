import type { Server as HttpServer, IncomingMessage, ServerResponse } from 'node:http';
import crypto from 'node:crypto';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { z } from 'zod';
import { verifySocketToken } from '@/lib/auth/guest-session';
import {
  getRoomByCode,
  removeParticipant,
  RoomServiceError,
  selectFranchise,
  setParticipantPresence,
  startAuction,
  toggleReady,
  updateRoomSettings,
  verifyParticipantMembershipById,
} from '@/lib/services/room-service';
import {
  selectFranchiseSchema,
  toggleReadySchema,
  updateRoomSettingsSchema,
} from '@/lib/validation/rooms';
import {
  getRoomChannel,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketAck,
} from '@/lib/realtime/events';

interface SocketData {
  participantId: string;
  roomId: string;
  roomCode: string;
}

type TypedServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

const removeParticipantSchema = z.object({
  targetParticipantId: z.string().uuid('Invalid participant ID.'),
});

const internalEmitSchema = z.object({
  roomId: z.string().uuid(),
  event: z.enum([
    'room:state',
    'participant:joined',
    'participant:presence',
    'participant:left',
    'participant:removed',
    'franchise:updated',
    'ready:updated',
    'room:settings_updated',
    'room:starting',
  ]),
  payload: z.record(z.string(), z.unknown()),
});

function formatSocketError(err: unknown): { code: string; error: string } {
  if (err instanceof RoomServiceError) {
    return { code: err.code, error: err.message };
  }
  if (err instanceof z.ZodError) {
    return {
      code: 'VALIDATION_ERROR',
      error: err.issues[0]?.message || 'Invalid request payload.',
    };
  }
  console.error('[socket] Unexpected error:', err);
  return {
    code: 'INTERNAL_ERROR',
    error: 'Unexpected server error. Please try again.',
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 64 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function safeCompareSecret(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface CreateSocketServerOptions {
  corsOrigin?: string | string[] | boolean;
  internalSecret?: string;
}

export function createRoomSocketServer(
  httpServer: HttpServer,
  options: CreateSocketServerOptions = {}
): TypedServer {
  const corsOrigin =
    options.corsOrigin ??
    (process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim())
      : ['http://localhost:3000']);

  const io: TypedServer = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOrigin,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Track active sockets per (roomId:participantId) so multi-tab / reconnects don't flicker presence
  const activeSockets = new Map<string, Set<string>>();

  const presenceKey = (roomId: string, participantId: string) =>
    `${roomId}:${participantId}`;

  const disconnectParticipantFromRoom = async (
    roomId: string,
    participantId: string
  ) => {
    const channel = getRoomChannel(roomId);
    const sockets = await io.in(channel).fetchSockets();
    for (const s of sockets) {
      if (s.data.participantId === participantId) {
        s.leave(channel);
        s.disconnect(true);
      }
    }
    activeSockets.delete(presenceKey(roomId, participantId));
  };

  // Handle lightweight HTTP health & internal broadcast webhook
  httpServer.on('request', async (req, res) => {
    const url = req.url?.split('?')[0];

    if (req.method === 'GET' && url === '/health') {
      sendJson(res, 200, { ok: true, service: 'ipl-bid-wars-socket' });
      return;
    }

    if (req.method === 'POST' && url === '/internal/emit') {
      const configuredSecret =
        options.internalSecret ?? process.env.INTERNAL_API_SECRET;
      if (configuredSecret) {
        const provided = req.headers['x-internal-secret'];
        const headerVal = Array.isArray(provided) ? provided[0] : provided;
        if (!safeCompareSecret(headerVal, configuredSecret)) {
          sendJson(res, 401, { error: 'Unauthorized' });
          return;
        }
      } else if (process.env.NODE_ENV === 'production') {
        sendJson(res, 503, { error: 'INTERNAL_API_SECRET not configured' });
        return;
      }

      try {
        const raw = await readJsonBody(req);
        const parsed = internalEmitSchema.safeParse(raw);
        if (!parsed.success) {
          sendJson(res, 400, { error: 'Invalid internal emit payload' });
          return;
        }

        const { roomId, event, payload } = parsed.data;
        const channel = getRoomChannel(roomId);
        io.to(channel).emit(event, payload as never);

        if (
          event === 'participant:removed' &&
          typeof payload.removedParticipantId === 'string'
        ) {
          await disconnectParticipantFromRoom(
            roomId,
            payload.removedParticipantId
          );
        }

        sendJson(res, 200, { ok: true });
      } catch {
        sendJson(res, 400, { error: 'Invalid JSON' });
      }
      return;
    }

    // Ignore socket.io engine paths; return 404 for unknown HTTP routes
    if (!url?.startsWith('/socket.io')) {
      sendJson(res, 404, { error: 'Not found' });
    }
  });

  // Authenticate every socket connection via signed token + DB membership check
  io.use(async (socket, next) => {
    try {
      const rawToken =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : null;
      const verified = verifySocketToken(rawToken);
      if (!verified) {
        next(new Error('UNAUTHORIZED: Invalid or expired socket token.'));
        return;
      }

      const { room, participant } = await verifyParticipantMembershipById(
        verified.roomId,
        verified.participantId
      );

      socket.data.participantId = participant.id;
      socket.data.roomId = room.id;
      socket.data.roomCode = room.code;
      next();
    } catch (err) {
      const msg =
        err instanceof RoomServiceError
          ? `${err.code}: ${err.message}`
          : 'UNAUTHORIZED: Authentication failed.';
      next(new Error(msg));
    }
  });

  async function runAction(
    socket: TypedSocket,
    ack: ((res: SocketAck) => void) | undefined,
    handler: () => Promise<SocketAck>
  ) {
    try {
      const result = await handler();
      ack?.(result);
    } catch (err) {
      const formatted = formatSocketError(err);
      socket.emit('room:error', formatted);
      ack?.({ ok: false, ...formatted });
    }
  }

  io.on('connection', async (socket) => {
    const { roomId, participantId, roomCode } = socket.data;
    const channel = getRoomChannel(roomId);
    const key = presenceKey(roomId, participantId);

    await socket.join(channel);

    let socketsForUser = activeSockets.get(key);
    if (!socketsForUser) {
      socketsForUser = new Set<string>();
      activeSockets.set(key, socketsForUser);
    }
    socketsForUser.add(socket.id);

    try {
      const updatedRoom = await setParticipantPresence(roomId, participantId, true);
      if (updatedRoom) {
        socket.emit('room:state', { room: updatedRoom });
        socket.to(channel).emit('participant:presence', {
          participantId,
          isOnline: true,
          room: updatedRoom,
        });
      }
    } catch (err) {
      console.error('[socket] Presence connect update failed:', err);
    }

    socket.on('room:sync', async (ack) => {
      await runAction(socket, ack, async () => {
        // Re-verify membership so removed participants cannot sync
        await verifyParticipantMembershipById(roomId, participantId);
        const { room } = await getRoomByCode(roomCode);
        socket.emit('room:state', { room });
        return { ok: true, room };
      });
    });

    socket.on('room:select_franchise', async (payload, ack) => {
      await runAction(socket, ack, async () => {
        const parsed = selectFranchiseSchema.parse(payload);
        const room = await selectFranchise(
          roomId,
          participantId,
          parsed.franchiseId
        );
        io.to(channel).emit('franchise:updated', {
          participantId,
          franchiseId: parsed.franchiseId,
          room,
        });
        return { ok: true, room };
      });
    });

    socket.on('room:toggle_ready', async (payload, ack) => {
      await runAction(socket, ack, async () => {
        const parsed = toggleReadySchema.parse(payload ?? {});
        const room = await toggleReady(roomId, participantId, parsed.isReady);
        const updated = room.participants.find((p) => p.id === participantId);
        io.to(channel).emit('ready:updated', {
          participantId,
          isReady: updated?.isReady ?? false,
          room,
        });
        return { ok: true, room };
      });
    });

    socket.on('room:update_settings', async (payload, ack) => {
      await runAction(socket, ack, async () => {
        const parsed = updateRoomSettingsSchema.parse(payload);
        const room = await updateRoomSettings(roomId, participantId, parsed);
        io.to(channel).emit('room:settings_updated', { room });
        return { ok: true, room };
      });
    });

    socket.on('room:remove_participant', async (payload, ack) => {
      await runAction(socket, ack, async () => {
        const parsed = removeParticipantSchema.parse(payload);
        const room = await removeParticipant(
          roomId,
          participantId,
          parsed.targetParticipantId
        );
        io.to(channel).emit('participant:removed', {
          removedParticipantId: parsed.targetParticipantId,
          room,
        });
        await disconnectParticipantFromRoom(
          roomId,
          parsed.targetParticipantId
        );
        return { ok: true, room };
      });
    });

    socket.on('room:start_auction', async (ack) => {
      await runAction(socket, ack, async () => {
        const room = await startAuction(roomId, participantId);
        const redirectUrl = `/auction/${room.code}`;
        io.to(channel).emit('room:starting', {
          roomCode: room.code,
          redirectUrl,
          room,
        });
        return { ok: true, room, redirectUrl };
      });
    });

    socket.on('disconnect', async () => {
      const set = activeSockets.get(key);
      if (set) {
        set.delete(socket.id);
        if (set.size > 0) {
          return;
        }
        activeSockets.delete(key);
      }

      try {
        const updatedRoom = await setParticipantPresence(
          roomId,
          participantId,
          false
        );
        if (updatedRoom) {
          io.to(channel).emit('participant:presence', {
            participantId,
            isOnline: false,
            room: updatedRoom,
          });
        }
      } catch (err) {
        console.error('[socket] Presence disconnect update failed:', err);
      }
    });
  });

  return io;
}
