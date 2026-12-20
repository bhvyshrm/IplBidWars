'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { UpdateRoomSettingsInput } from '@/lib/validation/rooms';
import type {
  AuctionSocketAck,
  ClientToServerEvents,
  RoomEventPayload,
  ServerToClientEvents,
  SocketAck,
} from '@/lib/realtime/events';
import type {
  AuctionStateSnapshot,
  AuctionTimerPayload,
} from '@/lib/realtime/auction-types';

export interface AuctionEventRecoveryResponse {
  events: Array<{
    eventId: string;
    sequenceNumber: number;
    type: string;
    playerId: string | null;
    playerName: string | null;
    franchiseId: string;
    participantId: string | null;
    actorName: string | null;
    isAi: boolean | null;
    previousAmount: number | null;
    amount: number | null;
    sequenceInLot: number;
    message: string | null;
    metadata: Record<string, unknown> | null;
  }>;
  nextSequence: number;
  roomCode: string;
}

export type SocketConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

export type EventSequenceStatus =
  | 'idle'
  | 'recovering'
  | 'buffering'
  | 'error';

type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface UseRoomSocketOptions {
  roomCode: string;
  currentParticipantId: string | null;
  socketToken: string | null;
  onRoomSnapshot: (room: PublicRoomSnapshot) => void;
  onRemoved?: () => void;
  onStarting?: (redirectUrl: string, room: PublicRoomSnapshot) => void;
  onServerError?: (message: string) => void;
  onSettingsUpdated?: (room: PublicRoomSnapshot) => void;
  onAuctionState?: (auction: AuctionStateSnapshot) => void;
  onAuctionTimer?: (timer: AuctionTimerPayload) => void;
  onParticipantEvent?: (
    type: 'joined' | 'left' | 'reconnected' | 'disconnected',
    payload: RoomEventPayload
  ) => void;
  refreshSocketToken?: () => Promise<string | null>;
  sessionId: string;
}

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL?.trim() || 'http://localhost:4000';

export function useRoomSocket({
  roomCode,
  sessionId,
  currentParticipantId,
  socketToken,
  onRoomSnapshot,
  onRemoved,
  onStarting,
  onServerError,
  onSettingsUpdated,
  onAuctionState,
  onAuctionTimer,
  onParticipantEvent,
  refreshSocketToken,
}: UseRoomSocketOptions) {
  const socketRef = useRef<TypedClientSocket | null>(null);
  const lastUpdatedAtRef = useRef<number>(0);
  const lastAuctionUpdatedAtRef = useRef<number>(0);
  const [connectionStatus, setConnectionStatus] =
    useState<SocketConnectionStatus>('disconnected');

  const [eventSequence, setEventSequence] = useState({
    lastProcessed: 0,
    status: 'idle' as EventSequenceStatus,
  });

  // Event sequence recovery effect
  useEffect(() => {
    let cancelled = false;

    if (eventSequence.status === 'recovering' || eventSequence.status === 'error') {
      setEventSequence({
        lastProcessed: eventSequence.lastProcessed,
        status: 'recovering',
      });

      const fromSequence = eventSequence.lastProcessed + 1;
      const url =
        `/api/auction-events?sessionId=${encodeURIComponent(sessionId)}&roomCode=${encodeURIComponent(roomCode)}&fromSequence=${fromSequence}`;

      fetch(url, { credentials: 'include' })
        .then((res) => {
          if (!res.ok) throw new Error('Failed to fetch recovery events');
          return res.json();
        })
        .then((data: AuctionEventRecoveryResponse) => {
          if (!cancelled) {
            setEventSequence({
              lastProcessed: data.nextSequence || eventSequence.lastProcessed,
              status: 'idle',
            });
          }
        })
        .catch((err) => {
          if (!cancelled) {
            console.error('Event recovery failed:', err);
            setEventSequence({
              lastProcessed: eventSequence.lastProcessed,
              status: 'error',
            });
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [eventSequence, sessionId, roomCode]);

  // Keep latest callbacks in refs to avoid tearing down socket on render
  const callbacksRef = useRef({
    onRoomSnapshot,
    onRemoved,
    onStarting,
    onServerError,
    onSettingsUpdated,
    onAuctionState,
    onAuctionTimer,
    onParticipantEvent,
    refreshSocketToken,
    currentParticipantId,
  });

  useEffect(() => {
    callbacksRef.current = {
      onRoomSnapshot,
      onRemoved,
      onStarting,
      onServerError,
      onSettingsUpdated,
      onAuctionState,
      onAuctionTimer,
      onParticipantEvent,
      refreshSocketToken,
      currentParticipantId,
    };
  });

  const applyAuthoritativeRoom = useCallback((room: PublicRoomSnapshot) => {
    const incomingTime = Date.parse(room.updatedAt);
    if (!Number.isNaN(incomingTime)) {
      if (incomingTime < lastUpdatedAtRef.current) {
        return; // Ignore stale snapshot
      }
      lastUpdatedAtRef.current = incomingTime;
    }
    callbacksRef.current.onRoomSnapshot(room);
  }, []);

  const applyAuthoritativeAuction = useCallback(
    (auction: AuctionStateSnapshot) => {
      const incomingTime = Date.parse(auction.updatedAt);
      if (!Number.isNaN(incomingTime)) {
        if (incomingTime < lastAuctionUpdatedAtRef.current) {
          return;
        }
        lastAuctionUpdatedAtRef.current = incomingTime;
      }
      callbacksRef.current.onAuctionState?.(auction);
    },
    []
  );

  useEffect(() => {
    if (!socketToken || !currentParticipantId) {
      setConnectionStatus('disconnected');
      return;
    }

    setConnectionStatus('connecting');
    const socket: TypedClientSocket = io(SOCKET_URL, {
      auth: { token: socketToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socketRef.current = socket;

    const handlePayload = (payload: RoomEventPayload) => {
      if (payload?.room) {
        applyAuthoritativeRoom(payload.room);
      }
    };

    socket.on('connect', () => {
      setConnectionStatus('connected');
      socket.emit('room:sync');
    });

    socket.on('disconnect', () => {
      setConnectionStatus((prev) =>
        prev === 'disconnected' ? 'disconnected' : 'reconnecting'
      );
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionStatus('reconnecting');
    });

    socket.io.on('reconnect', () => {
      setConnectionStatus('connected');
      socket.emit('room:sync');
    });

    socket.on('connect_error', async (err) => {
      setConnectionStatus('reconnecting');
      if (
        err.message.includes('UNAUTHORIZED') &&
        callbacksRef.current.refreshSocketToken
      ) {
        const fresh = await callbacksRef.current.refreshSocketToken();
        if (fresh && socketRef.current === socket) {
          socket.auth = { token: fresh };
        }
      }
    });

    socket.on('room:state', (payload) => {
      if (payload?.room) {
        applyAuthoritativeRoom(payload.room);
      }
    });

    socket.on('participant:joined', (payload) => {
      handlePayload(payload);
      callbacksRef.current.onParticipantEvent?.('joined', payload);
    });
    socket.on('participant:presence', (payload) => {
      handlePayload(payload);
      if (typeof payload.isOnline === 'boolean') {
        callbacksRef.current.onParticipantEvent?.(
          payload.isOnline ? 'reconnected' : 'disconnected',
          payload
        );
      }
    });
    socket.on('participant:left', (payload) => {
      handlePayload(payload);
      callbacksRef.current.onParticipantEvent?.('left', payload);
    });
    socket.on('franchise:updated', handlePayload);
    socket.on('ready:updated', handlePayload);
    socket.on('rules:acknowledged', handlePayload);

    socket.on('auction:state', (payload) => {
      if (payload?.auction) {
        applyAuthoritativeAuction(payload.auction);
      }
    });

    socket.on('auction:timer', (payload) => {
      if (payload) {
        callbacksRef.current.onAuctionTimer?.(payload);
      }
    });

    socket.on('room:settings_updated', (payload) => {
      if (payload?.room) {
        applyAuthoritativeRoom(payload.room);
        callbacksRef.current.onSettingsUpdated?.(payload.room);
      }
    });

    socket.on('participant:removed', (payload) => {
      if (
        payload.removedParticipantId &&
        payload.removedParticipantId === callbacksRef.current.currentParticipantId
      ) {
        callbacksRef.current.onRemoved?.();
        return;
      }
      if (payload?.room) {
        applyAuthoritativeRoom(payload.room);
      }
    });

    socket.on('room:starting', (payload) => {
      if (payload?.room) {
        applyAuthoritativeRoom(payload.room);
        callbacksRef.current.onStarting?.(
          payload.redirectUrl || `/auction/${roomCode}`,
          payload.room
        );
      }
    });

    socket.on('room:error', (payload) => {
      if (payload?.error) {
        callbacksRef.current.onServerError?.(payload.error);
      }
    });

    return () => {
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      setConnectionStatus('disconnected');
    };
  }, [roomCode, socketToken, currentParticipantId, applyAuthoritativeRoom, applyAuthoritativeAuction]);

  const emitWithAck = useCallback(
    <TArgs extends unknown[]>(
      emitFn: (socket: TypedClientSocket, cb: (res: SocketAck) => void, ...args: TArgs) => void,
      ...args: TArgs
    ): Promise<SocketAck | null> => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        return Promise.resolve(null);
      }

      return new Promise((resolve) => {
        const timeout = setTimeout(() => {
          resolve({
            ok: false,
            code: 'TIMEOUT',
            error: 'Server confirmation timed out.',
          });
        }, 5000);

        emitFn(
          socket,
          (res) => {
            clearTimeout(timeout);
            if (res?.ok && res.room) {
              applyAuthoritativeRoom(res.room);
            }
            resolve(res);
          },
          ...args
        );
      });
    },
    [applyAuthoritativeRoom]
  );

  const emitSelectFranchise = useCallback(
    (franchiseId: string) =>
      emitWithAck(
        (s, cb, id: string) => s.emit('room:select_franchise', { franchiseId: id }, cb),
        franchiseId
      ),
    [emitWithAck]
  );

  const emitToggleReady = useCallback(
    (isReady?: boolean) =>
      emitWithAck(
        (s, cb, ready?: boolean) => s.emit('room:toggle_ready', { isReady: ready }, cb),
        isReady
      ),
    [emitWithAck]
  );

  const emitAcknowledgeRules = useCallback(
    (acknowledged: boolean) =>
      emitWithAck(
        (s, cb, ackVal: boolean) =>
          s.emit('room:acknowledge_rules', { acknowledged: ackVal }, cb),
        acknowledged
      ),
    [emitWithAck]
  );

  const emitUpdateSettings = useCallback(
    (updates: UpdateRoomSettingsInput) =>
      emitWithAck(
        (s, cb, u: UpdateRoomSettingsInput) => s.emit('room:update_settings', u, cb),
        updates
      ),
    [emitWithAck]
  );

  const emitRemoveParticipant = useCallback(
    (targetParticipantId: string) =>
      emitWithAck(
        (s, cb, id: string) =>
          s.emit('room:remove_participant', { targetParticipantId: id }, cb),
        targetParticipantId
      ),
    [emitWithAck]
  );

  const emitStartAuction = useCallback(
    (setCode?: string, requirePoolIntro?: boolean) =>
      emitWithAck(
        (s, cb, sc?: string, rpi?: boolean) =>
          sc || rpi
            ? s.emit(
                'room:start_auction',
                {
                  ...(sc ? { setCode: sc } : {}),
                  ...(rpi ? { requirePoolIntro: true } : {}),
                },
                cb
              )
            : s.emit('room:start_auction', cb),
        setCode,
        requirePoolIntro
      ),
    [emitWithAck]
  );

  const emitSync = useCallback(() => {
    socketRef.current?.emit('room:sync');
  }, []);

  const emitAuctionWithAck = useCallback(
    <TArgs extends unknown[]>(
      emitFn: (
        socket: TypedClientSocket,
        cb: (res: AuctionSocketAck) => void,
        ...args: TArgs
      ) => void,
      ...args: TArgs
    ): Promise<AuctionSocketAck | null> => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        return Promise.resolve(null);
      }

      return new Promise((resolve) => {
        const timeout = setTimeout(() => {
          resolve({
            ok: false,
            code: 'TIMEOUT',
            error: 'Server confirmation timed out.',
          });
        }, 5000);

        emitFn(
          socket,
          (res) => {
            clearTimeout(timeout);
            if (res?.ok && res.auction) {
              applyAuthoritativeAuction(res.auction);
            }
            resolve(res);
          },
          ...args
        );
      });
    },
    [applyAuthoritativeAuction]
  );

  const emitAuctionSync = useCallback(
    () => emitAuctionWithAck((s, cb) => s.emit('auction:sync', cb)),
    [emitAuctionWithAck]
  );

  const emitPlaceBid = useCallback(
    (expectedAmount?: number) =>
      emitAuctionWithAck(
        (s, cb, amt?: number) =>
          s.emit('auction:place_bid', { expectedAmount: amt }, cb),
        expectedAmount
      ),
    [emitAuctionWithAck]
  );

  const emitPassLot = useCallback(
    () => emitAuctionWithAck((s, cb) => s.emit('auction:pass', cb)),
    [emitAuctionWithAck]
  );

  const emitNextPlayer = useCallback(
    () => emitAuctionWithAck((s, cb) => s.emit('auction:next_player', cb)),
    [emitAuctionWithAck]
  );

  const emitEnterSet = useCallback(
    (setCode: string, requirePoolIntro?: boolean) =>
      emitAuctionWithAck(
        (s, cb, sc: string, rpi?: boolean) =>
          s.emit(
            'auction:enter_set',
            { setCode: sc, ...(rpi ? { requirePoolIntro: true } : {}) },
            cb
          ),
        setCode,
        requirePoolIntro
      ),
    [emitAuctionWithAck]
  );

  const emitReauction = useCallback(
    (requirePoolIntro?: boolean) =>
      emitAuctionWithAck(
        (s, cb, rpi?: boolean) =>
          rpi
            ? s.emit('auction:reauction', { requirePoolIntro: true }, cb)
            : s.emit('auction:reauction', cb),
        requirePoolIntro
      ),
    [emitAuctionWithAck]
  );

  const emitStartPoolIntro = useCallback(
    () => emitAuctionWithAck((s, cb) => s.emit('auction:start_pool_intro', cb)),
    [emitAuctionWithAck]
  );

  const emitCompletePoolIntro = useCallback(
    () => emitAuctionWithAck((s, cb) => s.emit('auction:complete_pool_intro', cb)),
    [emitAuctionWithAck]
  );

  const emitPauseAuction = useCallback(
    () => emitAuctionWithAck((s, cb) => s.emit('auction:pause', cb)),
    [emitAuctionWithAck]
  );

  const emitResumeAuction = useCallback(
    () => emitAuctionWithAck((s, cb) => s.emit('auction:resume', cb)),
    [emitAuctionWithAck]
  );

  return {
    connectionStatus,
    emitSelectFranchise,
    emitToggleReady,
    emitAcknowledgeRules,
    emitUpdateSettings,
    emitRemoveParticipant,
    emitStartAuction,
    emitSync,
    emitAuctionSync,
    emitPlaceBid,
    emitPassLot,
    emitNextPlayer,
    emitEnterSet,
    emitReauction,
    emitStartPoolIntro,
    emitCompletePoolIntro,
    emitPauseAuction,
    emitResumeAuction,
  };
}
