'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { UpdateRoomSettingsInput } from '@/lib/validation/rooms';
import type {
  ClientToServerEvents,
  RoomEventPayload,
  ServerToClientEvents,
  SocketAck,
} from '@/lib/realtime/events';

export type SocketConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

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
  refreshSocketToken?: () => Promise<string | null>;
}

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL?.trim() || 'http://localhost:4000';

export function useRoomSocket({
  roomCode,
  currentParticipantId,
  socketToken,
  onRoomSnapshot,
  onRemoved,
  onStarting,
  onServerError,
  onSettingsUpdated,
  refreshSocketToken,
}: UseRoomSocketOptions) {
  const socketRef = useRef<TypedClientSocket | null>(null);
  const lastUpdatedAtRef = useRef<number>(0);
  const [connectionStatus, setConnectionStatus] =
    useState<SocketConnectionStatus>('disconnected');

  // Keep latest callbacks in refs to avoid tearing down socket on render
  const callbacksRef = useRef({
    onRoomSnapshot,
    onRemoved,
    onStarting,
    onServerError,
    onSettingsUpdated,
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

    socket.on('participant:joined', handlePayload);
    socket.on('participant:presence', handlePayload);
    socket.on('participant:left', handlePayload);
    socket.on('franchise:updated', handlePayload);
    socket.on('ready:updated', handlePayload);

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
  }, [roomCode, socketToken, currentParticipantId, applyAuthoritativeRoom]);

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
    () => emitWithAck((s, cb) => s.emit('room:start_auction', cb)),
    [emitWithAck]
  );

  const emitSync = useCallback(() => {
    socketRef.current?.emit('room:sync');
  }, []);

  return {
    connectionStatus,
    emitSelectFranchise,
    emitToggleReady,
    emitUpdateSettings,
    emitRemoveParticipant,
    emitStartAuction,
    emitSync,
  };
}
