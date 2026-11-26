import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { UpdateRoomSettingsInput } from '@/lib/validation/rooms';

export function getRoomChannel(roomId: string): string {
  return `room:${roomId}`;
}

export interface SocketAckSuccess<T = PublicRoomSnapshot> {
  ok: true;
  room: T;
  redirectUrl?: string;
}

export interface SocketAckError {
  ok: false;
  code: string;
  error: string;
}

export type SocketAck<T = PublicRoomSnapshot> =
  | SocketAckSuccess<T>
  | SocketAckError;

export interface RoomEventPayload {
  room: PublicRoomSnapshot;
  participantId?: string;
  franchiseId?: string;
  isReady?: boolean;
  isOnline?: boolean;
  removedParticipantId?: string;
  newHostParticipantId?: string | null;
  roomCode?: string;
  redirectUrl?: string;
}

export interface ServerToClientEvents {
  'room:state': (payload: { room: PublicRoomSnapshot }) => void;
  'participant:joined': (payload: RoomEventPayload) => void;
  'participant:presence': (payload: RoomEventPayload) => void;
  'participant:left': (payload: RoomEventPayload) => void;
  'participant:removed': (payload: RoomEventPayload) => void;
  'franchise:updated': (payload: RoomEventPayload) => void;
  'ready:updated': (payload: RoomEventPayload) => void;
  'room:settings_updated': (payload: RoomEventPayload) => void;
  'room:starting': (payload: RoomEventPayload) => void;
  'room:error': (payload: { code: string; error: string }) => void;
}

export interface ClientToServerEvents {
  'room:sync': (ack?: (res: SocketAck) => void) => void;
  'room:select_franchise': (
    payload: { franchiseId: string },
    ack?: (res: SocketAck) => void
  ) => void;
  'room:toggle_ready': (
    payload: { isReady?: boolean },
    ack?: (res: SocketAck) => void
  ) => void;
  'room:update_settings': (
    payload: UpdateRoomSettingsInput,
    ack?: (res: SocketAck) => void
  ) => void;
  'room:remove_participant': (
    payload: { targetParticipantId: string },
    ack?: (res: SocketAck) => void
  ) => void;
  'room:start_auction': (ack?: (res: SocketAck) => void) => void;
}
