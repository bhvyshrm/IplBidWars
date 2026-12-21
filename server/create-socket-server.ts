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
  updateRoomSettings,
  verifyParticipantMembershipById,
} from '@/lib/services/room-service';
import { getAuctionSessionByRoomId } from '@/lib/services/auction-service';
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
  type RoomEventPayload,
  type ServerToClientEvents,
  type SocketAck,
} from '@/lib/realtime/events';
import { AuctionEngineManager } from '@/lib/realtime/auction-engine';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';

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

const auctionEventPayloadSchema = z.object({
  auction_event_id: z.string().uuid(),
  auction_session_id: z.string().uuid(),
  event_type: z.enum([
    'AUCTION_STARTED',
    'PLAYER_PRESENTED',
    'BID_PLACED',
    'PARTICIPANT_PASSED',
    'TIMER_UPDATED',
    'PLAYER_SOLD',
    'PLAYER_UNSOLD',
    'AUCTION_PAUSED',
    'AUCTION_RESUMED',
    'NEXT_PLAYER',
    'SET_COMPLETED',
    'AUCTION_COMPLETED',
    'HOST_TRANSFERRED',
  ]),
  sequence_number: z.number().int(),
  player_id: z.string().uuid().optional().nullable(),
  player_name: z.string().optional().nullable(),
  franchise_id: z.string().optional().nullable(),
  participant_id: z.string().uuid().optional().nullable(),
  actor_name: z.string().optional().nullable(),
  is_ai: z.boolean(),
  previous_amount: z.number().optional().nullable(),
  amount: z.number().optional().nullable(),
  sequence_in_lot: z.number().int().optional().nullable(),
  message: z.string(),
  metadata: z.any().optional().nullable(),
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
    'room:starting',
    'auction:state',
    'auction_event',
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

  const auctionEngine = new AuctionEngineManager({
    onTickBroadcast: (roomId, timerPayload) => {
      io.to(getRoomChannel(roomId)).emit('auction:timer', timerPayload);
    },
    onStateBroadcast: (roomId, auction) => {
      io.to(getRoomChannel(roomId)).emit('auction:state', { auction });
    },
  });

  httpServer.on('close', () => {
    auctionEngine.disposeAll();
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

        if (event === 'room:starting' && payload.room) {
          const session = await getAuctionSessionByRoomId(roomId);
          const auction = auctionEngine.ensureRoomAuction(
            payload.room as PublicRoomSnapshot,
            session
          );
          io.to(channel).emit('auction:state', { auction });
        } else if (
          (event === 'participant:joined' || event === 'participant:left') &&
          payload.room
        ) {
          const roomSnap = payload.room as PublicRoomSnapshot;
          auctionEngine.syncRoomMetadata(roomSnap);
          const actorId =
            typeof payload.participantId === 'string'
              ? payload.participantId
              : null;
          const actor = actorId
            ? roomSnap.participants.find((p) => p.id === actorId)
            : null;
          auctionEngine.recordParticipantEvent(
            roomId,
            event === 'participant:joined'
              ? 'PARTICIPANT_JOINED'
              : 'PARTICIPANT_LEFT',
            actor?.displayName ?? 'A manager',
            actor?.selectedFranchise
          );
          io.to(channel).emit(event, {
            participantId: typeof payload.participantId === 'string'
              ? payload.participantId
              : undefined,
            room: roomSnap,
          } as RoomEventPayload);
        } else if (
          event === 'participant:removed' &&
          typeof payload.removedParticipantId === 'string'
        ) {
          await disconnectParticipantFromRoom(
            roomId,
            payload.removedParticipantId
          );
        } else if (event === 'auction_event') {
          const parsedEvent = auctionEventPayloadSchema.safeParse(payload);
          if (parsedEvent.success) {
            const eventData = parsedEvent.data;
            io.to(channel).emit('auction:activity', {
              eventId: eventData.auction_event_id,
              sequenceNumber: eventData.sequence_number,
              type: eventData.event_type,
              playerId: eventData.player_id,
              playerName: eventData.player_name,
              franchiseId: eventData.franchise_id,
              participantId: eventData.participant_id,
              actorName: eventData.actor_name,
              isAi: eventData.is_ai,
              previousAmount: eventData.previous_amount,
              amount: eventData.amount,
              sequenceInLot: eventData.sequence_in_lot,
              message: eventData.message,
              metadata: eventData.metadata,
            });
          }
        } else {
          io.to(channel).emit(event, payload as never);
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

  io.on('connection', async (socket) => {
    const { roomId, participantId, roomCode } = socket.data;
    const channel = getRoomChannel(roomId);
    const key = presenceKey(roomId, participantId);

    await socket.join(channel);

    let socketsForUser = activeSockets.get(key);
    const wasOffline = !socketsForUser || socketsForUser.size === 0;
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

        if (
          updatedRoom.status === 'starting' ||
          updatedRoom.status === 'completed'
        ) {
          const session = await getAuctionSessionByRoomId(roomId);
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
          socket.to(channel).emit('auction:state', { auction });
        }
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

    socket.on('room:acknowledge_rules', async (payload, ack) => {
      await runAction(socket, ack, async () => {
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
        const auction = auctionEngine.ensureRoomAuction(room, session);
        socket.emit('auction:state', { auction });
        return { ok: true, auction };
      });
    });

    socket.on('auction:place_bid', async (payload, ack) => {
      await runAuctionAction(socket, ack, async () => {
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
        io.to(channel).emit('auction:state', { auction: result.auction });
        return result;
      });
    });

    socket.on('auction:pass', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        await verifyParticipantMembershipById(roomId, participantId);
        const result = await auctionEngine.passLot(roomId, participantId);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        io.to(channel).emit('auction:state', { auction: result.auction });
        return result;
      });
    });

    socket.on('auction:next_player', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        await verifyParticipantMembershipById(roomId, participantId);
        const result = await auctionEngine.nextPlayer(roomId, participantId);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        io.to(channel).emit('auction:state', { auction: result.auction });
        return result;
      });
    });

    socket.on('auction:enter_set', async (payload, ack) => {
      await runAuctionAction(socket, ack, async () => {
        await verifyParticipantMembershipById(roomId, participantId);
        const setCode = typeof payload?.setCode === 'string' ? payload.setCode : '';
        const requirePoolIntro = payload?.requirePoolIntro === true;
        const result = await auctionEngine.enterSet(roomId, participantId, setCode, {
          requirePoolIntro,
        });
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        io.to(channel).emit('auction:state', { auction: result.auction });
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
        await verifyParticipantMembershipById(roomId, participantId);
        const result = await auctionEngine.reauctionLot(roomId, participantId, {
          requirePoolIntro,
        });
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        io.to(channel).emit('auction:state', { auction: result.auction });
        return result;
      });
    });

    socket.on('auction:start_pool_intro', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        await verifyParticipantMembershipById(roomId, participantId);
        const result = await auctionEngine.startPoolIntro(roomId, participantId);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        io.to(channel).emit('auction:state', { auction: result.auction });
        return result;
      });
    });

    socket.on('auction:complete_pool_intro', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        await verifyParticipantMembershipById(roomId, participantId);
        const result = await auctionEngine.completePoolIntro(roomId);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        io.to(channel).emit('auction:state', { auction: result.auction });
        return result;
      });
    });

    socket.on('auction:pause', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        await verifyParticipantMembershipById(roomId, participantId);
        const result = await auctionEngine.setPaused(roomId, participantId, true);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        io.to(channel).emit('auction:state', { auction: result.auction });
        return result;
      });
    });

    socket.on('auction:resume', async (ack) => {
      await runAuctionAction(socket, ack, async () => {
        await verifyParticipantMembershipById(roomId, participantId);
        const result = await auctionEngine.setPaused(roomId, participantId, false);
        if (!result.ok) {
          socket.emit('room:error', { code: result.code, error: result.error });
          return result;
        }
        io.to(channel).emit('auction:state', { auction: result.auction });
        return result;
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
        }
      } catch (err) {
        console.error('[socket] Presence disconnect update failed:', err);
      }
    });
  });

  return io;
}
