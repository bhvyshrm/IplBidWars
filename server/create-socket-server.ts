import type { Server as HttpServer, IncomingMessage, ServerResponse } from 'node:http';
import crypto from 'node:crypto';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { z } from 'zod';
import { verifySocketToken } from '@/lib/auth/guest-session';
import {
  acknowledgeRules,
  getRoomByCode,
  removeParticipant,
  RoomServiceError,
  selectFranchise,
  setParticipantPresence,
  startAuction,
  toggleReady,
  transferHostOnDisconnect,
  updateRoomSettings,
  verifyParticipantMembershipById,
} from '@/lib/services/room-service';
import { getAuctionSessionByRoomId } from '@/lib/services/auction-service';
import {
  checkSlidingWindowLimit,
  enforceKeyedRateLimit,
} from '@/lib/api/rate-limit';
import {
  acknowledgeRulesSchema,
  selectFranchiseSchema,
  toggleReadySchema,
  updateRoomSettingsSchema,
} from '@/lib/validation/rooms';
import {
  getRoomChannel,
  type AuctionSocketAck,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketAck,
} from '@/lib/realtime/events';
import { AuctionEngineManager } from '@/lib/realtime/auction-engine';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';

interface SocketData {
  participantId: string;
  roomId: string;
  roomCode: string;
  forcedDisconnect?: boolean;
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
    'rules:acknowledged',
    'room:settings_updated',
    'room:updated',
    'host:transferred',
    'room:starting',
    'auction:state',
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
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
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

export const DEFAULT_HOST_DISCONNECT_GRACE_MS = 60_000;

export interface SocketRateLimitRule {
  limit: number;
  windowMs: number;
}

export interface SocketRateLimitConfig {
  bidPerSession: SocketRateLimitRule;
  bidPerRoom: SocketRateLimitRule;
  passPerSession: SocketRateLimitRule;
  passPerRoom: SocketRateLimitRule;
  lobbyActionPerSession: SocketRateLimitRule;
  hostActionPerSession: SocketRateLimitRule;
  connectionPerIp: SocketRateLimitRule;
}

export const DEFAULT_SOCKET_RATE_LIMITS: SocketRateLimitConfig = {
  bidPerSession: { limit: 10, windowMs: 5_000 },
  bidPerRoom: { limit: 40, windowMs: 5_000 },
  passPerSession: { limit: 6, windowMs: 5_000 },
  passPerRoom: { limit: 25, windowMs: 5_000 },
  lobbyActionPerSession: { limit: 20, windowMs: 10_000 },
  hostActionPerSession: { limit: 15, windowMs: 10_000 },
  connectionPerIp: { limit: 120, windowMs: 60_000 },
};

function getSocketClientIp(socket: Socket): string {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  const headerVal = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (headerVal) {
    const first = headerVal.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = socket.handshake.headers['x-real-ip'];
  const realIpVal = Array.isArray(realIp) ? realIp[0] : realIp;
  if (realIpVal?.trim()) return realIpVal.trim();
  return socket.handshake.address || '127.0.0.1';
}

export interface SocketStartupEnvCheckResult {
  ok: boolean;
  missingOrInvalid: string[];
  warnings: string[];
}

/**
 * Validates required Socket.IO server environment variables in production
 * without ever exposing secret values.
 */
export function validateSocketStartupEnv(
  env: NodeJS.ProcessEnv = process.env
): SocketStartupEnvCheckResult {
  if (env.NODE_ENV !== 'production') {
    return { ok: true, missingOrInvalid: [], warnings: [] };
  }

  const missingOrInvalid: string[] = [];
  const warnings: string[] = [];

  if (!env.DATABASE_URL?.trim()) {
    missingOrInvalid.push('DATABASE_URL');
  }
  if (!env.SESSION_SECRET || env.SESSION_SECRET.trim().length < 16) {
    missingOrInvalid.push('SESSION_SECRET (must be at least 16 characters)');
  }
  if (!env.INTERNAL_API_SECRET || env.INTERNAL_API_SECRET.trim().length < 16) {
    missingOrInvalid.push(
      'INTERNAL_API_SECRET (must be at least 16 characters)'
    );
  }
  if (!env.CORS_ORIGIN?.trim()) {
    warnings.push(
      'CORS_ORIGIN is unset in production; Socket.IO will default to http://localhost:3000.'
    );
  }

  return {
    ok: missingOrInvalid.length === 0,
    missingOrInvalid,
    warnings,
  };
}

export interface CreateSocketServerOptions {
  corsOrigin?: string | string[] | boolean;
  internalSecret?: string;
  hostDisconnectGraceMs?: number;
  rateLimits?: Partial<SocketRateLimitConfig>;
  bootstrapOnStart?: boolean;
}

export function createRoomSocketServer(
  httpServer: HttpServer,
  options: CreateSocketServerOptions = {}
): TypedServer {
  const hostDisconnectGraceMs =
    options.hostDisconnectGraceMs !== undefined &&
    Number.isFinite(options.hostDisconnectGraceMs) &&
    options.hostDisconnectGraceMs >= 0
      ? options.hostDisconnectGraceMs
      : DEFAULT_HOST_DISCONNECT_GRACE_MS;

  const rateLimits: SocketRateLimitConfig = {
    bidPerSession:
      options.rateLimits?.bidPerSession ?? DEFAULT_SOCKET_RATE_LIMITS.bidPerSession,
    bidPerRoom:
      options.rateLimits?.bidPerRoom ?? DEFAULT_SOCKET_RATE_LIMITS.bidPerRoom,
    passPerSession:
      options.rateLimits?.passPerSession ?? DEFAULT_SOCKET_RATE_LIMITS.passPerSession,
    passPerRoom:
      options.rateLimits?.passPerRoom ?? DEFAULT_SOCKET_RATE_LIMITS.passPerRoom,
    lobbyActionPerSession:
      options.rateLimits?.lobbyActionPerSession ??
      DEFAULT_SOCKET_RATE_LIMITS.lobbyActionPerSession,
    hostActionPerSession:
      options.rateLimits?.hostActionPerSession ??
      DEFAULT_SOCKET_RATE_LIMITS.hostActionPerSession,
    connectionPerIp:
      options.rateLimits?.connectionPerIp ?? DEFAULT_SOCKET_RATE_LIMITS.connectionPerIp,
  };

  let isClosing = false;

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

  const auctionEngine = new AuctionEngineManager({
    onTickBroadcast: (roomId, timerPayload) => {
      io.to(getRoomChannel(roomId)).emit('auction:timer', timerPayload);
    },
    onStateBroadcast: (roomId, auction) => {
      io.to(getRoomChannel(roomId)).emit('auction:state', { auction });
    },
  });

  // Track active sockets per (roomId:participantId) so multi-tab / reconnects don't flicker presence
  const activeSockets = new Map<string, Set<string>>();

  // Track pending host-disconnect grace period timers keyed by roomId
  const hostDisconnectTimers = new Map<
    string,
    { participantId: string; timer: ReturnType<typeof setTimeout> }
  >();

  const presenceKey = (roomId: string, participantId: string) =>
    `${roomId}:${participantId}`;

  const cancelHostDisconnectTimer = (
    roomId: string,
    participantId?: string
  ) => {
    const pending = hostDisconnectTimers.get(roomId);
    if (!pending) return;
    if (participantId && pending.participantId !== participantId) return;
    clearTimeout(pending.timer);
    hostDisconnectTimers.delete(roomId);
  };

  const scheduleHostDisconnectTransfer = (
    roomId: string,
    disconnectedHostId: string
  ) => {
    if (isClosing) return;
    cancelHostDisconnectTimer(roomId);

    const timer = setTimeout(async () => {
      const current = hostDisconnectTimers.get(roomId);
      if (!current || current.timer !== timer) {
        return;
      }
      hostDisconnectTimers.delete(roomId);

      if (isClosing) return;
      const hostSockets = activeSockets.get(
        presenceKey(roomId, disconnectedHostId)
      );
      if (hostSockets && hostSockets.size > 0) {
        return;
      }

      try {
        const transfer = await transferHostOnDisconnect(
          roomId,
          disconnectedHostId
        );
        if (!transfer.transferred || !transfer.room || isClosing) {
          return;
        }

        // DB transfer is already committed; sync engine metadata before broadcasting
        auctionEngine.syncRoomMetadata(transfer.room);
        const channel = getRoomChannel(roomId);
        io.to(channel).emit('host:transferred', {
          previousHostParticipantId: transfer.previousHostParticipantId,
          newHostParticipantId: transfer.newHostParticipantId,
          room: transfer.room,
        });
        io.to(channel).emit('room:state', { room: transfer.room });
      } catch (err) {
        console.error('[socket] Host disconnect transfer failed:', err);
      }
    }, hostDisconnectGraceMs);

    timer.unref?.();
    hostDisconnectTimers.set(roomId, {
      participantId: disconnectedHostId,
      timer,
    });
  };

  const cleanupResources = () => {
    isClosing = true;
    for (const pending of hostDisconnectTimers.values()) {
      clearTimeout(pending.timer);
    }
    hostDisconnectTimers.clear();
    auctionEngine.disposeAll();
  };

  httpServer.on('close', cleanupResources);

  if (options.bootstrapOnStart) {
    void auctionEngine
      .bootstrapActiveRoomsFromDatabase()
      .then(({ hydratedRoomIds, resolvedRoomIds }) => {
        console.log(
          `[ipl-bid-wars-socket] Bootstrapped ${hydratedRoomIds.length} active/paused room(s); resolved ${resolvedRoomIds.length} expired lot(s).`
        );
      })
      .catch((err) => {
        console.error(
          '[ipl-bid-wars-socket] Startup room recovery failed:',
          err
        );
      });
  }

  const disconnectParticipantFromRoom = async (
    roomId: string,
    participantId: string
  ) => {
    const channel = getRoomChannel(roomId);
    const sockets = await io.in(channel).fetchSockets();
    for (const s of sockets) {
      if (s.data.participantId === participantId) {
        s.data.forcedDisconnect = true;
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

        if (event === 'auction:state') {
          let synced: Awaited<
            ReturnType<typeof auctionEngine.syncFromDatabase>
          >;
          try {
            synced = await auctionEngine.syncFromDatabase(roomId, {
              forceReload: true,
            });
          } catch (err) {
            console.error(
              '[socket] Failed to sync room from DB on internal emit:',
              err
            );
            sendJson(res, 503, {
              error: 'Failed to synchronize auction state from database',
            });
            return;
          }
          if (!synced) {
            sendJson(res, 404, { error: 'Auction session not found' });
            return;
          }
          if (synced.changed) {
            io.to(channel).emit('auction:state', { auction: synced.auction });
          }
          sendJson(res, 200, { ok: true, deduplicated: !synced.changed });
          return;
        }

        if (event === 'room:starting' && payload.room) {
          io.to(channel).emit('room:starting', payload as never);
          let synced: Awaited<
            ReturnType<typeof auctionEngine.syncFromDatabase>
          >;
          try {
            synced = await auctionEngine.syncFromDatabase(roomId, {
              room: payload.room as PublicRoomSnapshot,
              forceReload: true,
            });
          } catch (err) {
            console.error(
              '[socket] Failed to initialize room from DB on room:starting:',
              err
            );
            sendJson(res, 503, {
              error: 'Failed to initialize auction state from database',
            });
            return;
          }
          if (synced && synced.changed) {
            io.to(channel).emit('auction:state', { auction: synced.auction });
          }
          sendJson(res, 200, { ok: true });
          return;
        }

        if (
          (event === 'participant:joined' || event === 'participant:left') &&
          payload.room
        ) {
          const roomSnap = payload.room as PublicRoomSnapshot;
          if (event === 'participant:left') {
            const pending = hostDisconnectTimers.get(roomId);
            if (pending && roomSnap.hostParticipantId !== pending.participantId) {
              cancelHostDisconnectTimer(roomId);
            }
          }
          auctionEngine.syncRoomMetadata(roomSnap);
          const actorId =
            typeof payload.participantId === 'string'
              ? payload.participantId
              : null;
          const actor = actorId
            ? roomSnap.participants.find((p) => p.id === actorId)
            : null;
          const updatedAuction = auctionEngine.recordParticipantEvent(
            roomId,
            event === 'participant:joined'
              ? 'PARTICIPANT_JOINED'
              : 'PARTICIPANT_LEFT',
            actor?.displayName ?? 'A manager',
            actor?.selectedFranchise
          );
          io.to(channel).emit(event, payload as never);
          if (updatedAuction) {
            io.to(channel).emit('auction:state', { auction: updatedAuction });
          }
          if (event === 'participant:left' && actorId) {
            await disconnectParticipantFromRoom(roomId, actorId);
          }
          sendJson(res, 200, { ok: true });
          return;
        }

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
    const ip = getSocketClientIp(socket);
    const connLimit = checkSlidingWindowLimit({
      key: `socket-conn:${ip}`,
      limit: rateLimits.connectionPerIp.limit,
      windowMs: rateLimits.connectionPerIp.windowMs,
    });
    if (!connLimit.allowed) {
      next(
        new Error(
          'RATE_LIMITED: Too many connection attempts. Please wait a moment before trying again.'
        )
      );
      return;
    }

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

  async function runAuctionAction(
    socket: TypedSocket,
    ack: ((res: AuctionSocketAck) => void) | undefined,
    handler: () => Promise<AuctionSocketAck>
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

  io.on('connection', (socket) => {
    const { roomId, participantId, roomCode } = socket.data;
    const channel = getRoomChannel(roomId);
    const key = presenceKey(roomId, participantId);

    // Join room synchronously (in-memory adapter resolves immediately) and register
    // all event handlers BEFORE any async DB await so early client emits (room:sync,
    // room:acknowledge_rules, auction:place_bid, disconnect) are never dropped.
    const joinPromise = Promise.resolve(socket.join(channel));

    let socketsForUser = activeSockets.get(key);
    const wasOffline = !socketsForUser || socketsForUser.size === 0;
    if (!socketsForUser) {
      socketsForUser = new Set<string>();
      activeSockets.set(key, socketsForUser);
    }
    socketsForUser.add(socket.id);
    // Cancel any pending host-disconnect transfer immediately if the host reconnected
    cancelHostDisconnectTimer(roomId, participantId);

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
        enforceKeyedRateLimit({
          key: `socket-lobby:${roomId}:${participantId}`,
          ...rateLimits.lobbyActionPerSession,
          message: 'Too many lobby actions. Please wait a moment before trying again.',
        });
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
        enforceKeyedRateLimit({
          key: `socket-lobby:${roomId}:${participantId}`,
          ...rateLimits.lobbyActionPerSession,
          message: 'Too many lobby actions. Please wait a moment before trying again.',
        });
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

    socket.on('room:acknowledge_rules', async (payload, ack) => {
      await runAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-lobby:${roomId}:${participantId}`,
          ...rateLimits.lobbyActionPerSession,
          message: 'Too many lobby actions. Please wait a moment before trying again.',
        });
        const parsed = acknowledgeRulesSchema.parse(payload ?? {});
        const room = await acknowledgeRules(
          roomId,
          participantId,
          parsed.acknowledged
        );
        const updated = room.participants.find((p) => p.id === participantId);
        io.to(channel).emit('rules:acknowledged', {
          participantId,
          rulesAcknowledged: updated?.rulesAcknowledged ?? false,
          isReady: updated?.isReady ?? false,
          room,
        });
        return { ok: true, room };
      });
    });

    socket.on('room:update_settings', async (payload, ack) => {
      await runAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-host:${roomId}:${participantId}`,
          ...rateLimits.hostActionPerSession,
          message: 'Too many host actions. Please wait a moment before trying again.',
        });
        const parsed = updateRoomSettingsSchema.parse(payload);
        const room = await updateRoomSettings(roomId, participantId, parsed);
        io.to(channel).emit('room:settings_updated', { room });
        return { ok: true, room };
      });
    });

    socket.on('room:remove_participant', async (payload, ack) => {
      await runAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-host:${roomId}:${participantId}`,
          ...rateLimits.hostActionPerSession,
          message: 'Too many host actions. Please wait a moment before trying again.',
        });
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

    socket.on('room:start_auction', async (payloadOrAck, maybeAck) => {
      const ack =
        typeof payloadOrAck === 'function' ? payloadOrAck : maybeAck;
      const initialSetCode =
        typeof payloadOrAck === 'object' && payloadOrAck?.setCode
          ? payloadOrAck.setCode
          : undefined;
      const requirePoolIntro =
        typeof payloadOrAck === 'object' &&
        payloadOrAck?.requirePoolIntro === true;
      await runAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-host:${roomId}:${participantId}`,
          ...rateLimits.hostActionPerSession,
          message: 'Too many host actions. Please wait a moment before trying again.',
        });
        const room = await startAuction(roomId, participantId, {
          initialSetCode,
          requirePoolIntro,
        });
        const redirectUrl = `/auction/${room.code}`;
        const session = await getAuctionSessionByRoomId(room.id);
        const auction = auctionEngine.ensureRoomAuction(room, session);
        io.to(channel).emit('room:starting', {
          roomCode: room.code,
          redirectUrl,
          room,
        });
        io.to(channel).emit('auction:state', { auction });
        return { ok: true, room, redirectUrl };
      });
    });

    socket.on('auction:sync', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        await verifyParticipantMembershipById(roomId, participantId);
        const { room } = await getRoomByCode(roomCode);
        if (room.status === 'waiting') {
          return {
            ok: false,
            code: 'AUCTION_NOT_STARTED',
            error: 'Auction has not started yet.',
          };
        }
        const session = await getAuctionSessionByRoomId(room.id);
        const synced = await auctionEngine.syncFromDatabase(room.id, {
          room,
          session,
        });
        const auction =
          synced?.auction ?? auctionEngine.ensureRoomAuction(room, session);
        socket.emit('auction:state', { auction });
        return { ok: true, auction };
      });
    });

    socket.on('auction:place_bid', async (payload, ack) => {
      await runAuctionAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-bid:${roomId}:${participantId}`,
          ...rateLimits.bidPerSession,
          message: 'Too many bid requests. Please slow down and try again.',
        });
        enforceKeyedRateLimit({
          key: `socket-bid-room:${roomId}`,
          ...rateLimits.bidPerRoom,
          message: 'This auction room is receiving too many bids right now. Please retry shortly.',
        });
        await verifyParticipantMembershipById(roomId, participantId);
        const expectedAmount =
          typeof payload?.expectedAmount === 'number'
            ? payload.expectedAmount
            : undefined;
        const result = await auctionEngine.placeBid(
          roomId,
          participantId,
          expectedAmount
        );
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        return result;
      });
    });

    socket.on('auction:pass', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-pass:${roomId}:${participantId}`,
          ...rateLimits.passPerSession,
          message: 'Too many pass requests. Please wait a moment before trying again.',
        });
        enforceKeyedRateLimit({
          key: `socket-pass-room:${roomId}`,
          ...rateLimits.passPerRoom,
          message: 'This auction room is receiving too many pass requests right now. Please retry shortly.',
        });
        await verifyParticipantMembershipById(roomId, participantId);
        const result = await auctionEngine.passLot(roomId, participantId);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        return result;
      });
    });

    socket.on('auction:next_player', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-host:${roomId}:${participantId}`,
          ...rateLimits.hostActionPerSession,
          message: 'Too many host actions. Please wait a moment before trying again.',
        });
        const { room } = await verifyParticipantMembershipById(
          roomId,
          participantId
        );
        auctionEngine.syncHostParticipantId(roomId, room.hostParticipantId);
        const result = await auctionEngine.nextPlayer(roomId, participantId);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        return result;
      });
    });

    socket.on('auction:enter_set', async (payload, ack) => {
      await runAuctionAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-host:${roomId}:${participantId}`,
          ...rateLimits.hostActionPerSession,
          message: 'Too many host actions. Please wait a moment before trying again.',
        });
        const { room } = await verifyParticipantMembershipById(
          roomId,
          participantId
        );
        auctionEngine.syncHostParticipantId(roomId, room.hostParticipantId);
        const setCode = typeof payload?.setCode === 'string' ? payload.setCode : '';
        const requirePoolIntro = payload?.requirePoolIntro === true;
        const result = await auctionEngine.enterSet(roomId, participantId, setCode, {
          requirePoolIntro,
        });
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        return result;
      });
    });

    socket.on('auction:reauction', async (payloadOrAck, maybeAck) => {
      const ack =
        typeof payloadOrAck === 'function' ? payloadOrAck : maybeAck;
      const requirePoolIntro =
        typeof payloadOrAck === 'object' &&
        payloadOrAck?.requirePoolIntro === true;
      await runAuctionAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-host:${roomId}:${participantId}`,
          ...rateLimits.hostActionPerSession,
          message: 'Too many host actions. Please wait a moment before trying again.',
        });
        const { room } = await verifyParticipantMembershipById(
          roomId,
          participantId
        );
        auctionEngine.syncHostParticipantId(roomId, room.hostParticipantId);
        const result = await auctionEngine.reauctionLot(roomId, participantId, {
          requirePoolIntro,
        });
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        return result;
      });
    });

    socket.on('auction:start_pool_intro', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-host:${roomId}:${participantId}`,
          ...rateLimits.hostActionPerSession,
          message: 'Too many host actions. Please wait a moment before trying again.',
        });
        const { room } = await verifyParticipantMembershipById(
          roomId,
          participantId
        );
        auctionEngine.syncHostParticipantId(roomId, room.hostParticipantId);
        const result = await auctionEngine.startPoolIntro(roomId, participantId);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        return result;
      });
    });

    socket.on('auction:complete_pool_intro', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-lobby:${roomId}:${participantId}`,
          ...rateLimits.lobbyActionPerSession,
          message: 'Too many requests. Please wait a moment before trying again.',
        });
        await verifyParticipantMembershipById(roomId, participantId);
        const result = await auctionEngine.completePoolIntro(roomId);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        return result;
      });
    });

    socket.on('auction:pause', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-host:${roomId}:${participantId}`,
          ...rateLimits.hostActionPerSession,
          message: 'Too many host actions. Please wait a moment before trying again.',
        });
        const { room } = await verifyParticipantMembershipById(
          roomId,
          participantId
        );
        auctionEngine.syncHostParticipantId(roomId, room.hostParticipantId);
        const result = await auctionEngine.setPaused(roomId, participantId, true);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        return result;
      });
    });

    socket.on('auction:resume', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        enforceKeyedRateLimit({
          key: `socket-host:${roomId}:${participantId}`,
          ...rateLimits.hostActionPerSession,
          message: 'Too many host actions. Please wait a moment before trying again.',
        });
        const { room } = await verifyParticipantMembershipById(
          roomId,
          participantId
        );
        auctionEngine.syncHostParticipantId(roomId, room.hostParticipantId);
        const result = await auctionEngine.setPaused(roomId, participantId, false);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        return result;
      });
    });

    socket.on('disconnect', async () => {
      if (socket.data.forcedDisconnect) {
        return;
      }
      const set = activeSockets.get(key);
      if (set) {
        set.delete(socket.id);
        if (set.size > 0) {
          return;
        }
        activeSockets.delete(key);
      }

      if (isClosing) {
        return;
      }

      try {
        const updatedRoom = await setParticipantPresence(
          roomId,
          participantId,
          false
        );
        if (!updatedRoom || isClosing) {
          return;
        }

        // Guard against reconnect occurring while the presence DB update was in flight
        const currentSet = activeSockets.get(key);
        if (currentSet && currentSet.size > 0) {
          return;
        }

        io.to(channel).emit('participant:presence', {
          participantId,
          isOnline: false,
          room: updatedRoom,
        });
        if (updatedRoom.status === 'starting') {
          auctionEngine.syncRoomMetadata(updatedRoom);
          const p = updatedRoom.participants.find(
            (item) => item.id === participantId
          );
          const updatedAuction = auctionEngine.recordParticipantEvent(
            roomId,
            'PARTICIPANT_DISCONNECTED',
            p?.displayName ?? 'A manager',
            p?.selectedFranchise
          );
          if (updatedAuction) {
            io.to(channel).emit('auction:state', { auction: updatedAuction });
          }
        }

        if (
          updatedRoom.gameMode !== 'single_player' &&
          updatedRoom.status !== 'completed' &&
          updatedRoom.hostParticipantId === participantId
        ) {
          scheduleHostDisconnectTransfer(roomId, participantId);
        }
      } catch (err) {
        console.error('[socket] Presence disconnect update failed:', err);
      }
    });

    // Mark participant online and broadcast initial state asynchronously after handlers are bound
    void (async () => {
      try {
        await joinPromise;
        if (
          isClosing ||
          socket.disconnected ||
          !activeSockets.get(key)?.has(socket.id)
        ) {
          return;
        }
        const updatedRoom = await setParticipantPresence(
          roomId,
          participantId,
          true
        );
        if (
          !updatedRoom ||
          isClosing ||
          socket.disconnected ||
          !activeSockets.get(key)?.has(socket.id)
        ) {
          return;
        }

        socket.emit('room:state', { room: updatedRoom });
        socket.to(channel).emit('participant:presence', {
          participantId,
          isOnline: true,
          room: updatedRoom,
        });

        if (
          updatedRoom.status === 'starting' ||
          updatedRoom.status === 'completed'
        ) {
          const session = await getAuctionSessionByRoomId(roomId);
          if (
            isClosing ||
            socket.disconnected ||
            !activeSockets.get(key)?.has(socket.id)
          ) {
            return;
          }
          const auction = auctionEngine.ensureRoomAuction(updatedRoom, session);
          if (wasOffline) {
            const p = updatedRoom.participants.find(
              (item) => item.id === participantId
            );
            if (p) {
              auctionEngine.recordParticipantEvent(
                roomId,
                'PARTICIPANT_RECONNECTED',
                p.displayName,
                p.selectedFranchise
              );
            }
          }
          socket.emit('auction:state', { auction });
          if (wasOffline) {
            socket.to(channel).emit('auction:state', { auction });
          }
        }
      } catch (err) {
        console.error('[socket] Presence connect update failed:', err);
      }
    })();
  });

  return io;
}
