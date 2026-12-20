import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { UpdateRoomSettingsInput } from '@/lib/validation/rooms';
import type {
  AuctionStateSnapshot,
  AuctionTimerPayload,
} from '@/lib/realtime/auction-types';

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

export interface AuctionSocketAckSuccess {
  ok: true;
  auction: AuctionStateSnapshot;
}

export type AuctionSocketAck = AuctionSocketAckSuccess | SocketAckError;

export interface RoomEventPayload {
  room: PublicRoomSnapshot;
  participantId?: string;
  franchiseId?: string;
  isReady?: boolean;
  rulesAcknowledged?: boolean;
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
  'rules:acknowledged': (payload: RoomEventPayload) => void;
  'room:settings_updated': (payload: RoomEventPayload) => void;
  'room:starting': (payload: RoomEventPayload) => void;
  'room:error': (payload: { code: string; error: string }) => void;
  'auction:state': (payload: { auction: AuctionStateSnapshot }) => void;
  'auction:timer': (payload: AuctionTimerPayload) => void;
  'auction:activity': (payload: {
    eventId: string;
    sequenceNumber: number;
    type: string;
    playerId?: string | null;
    playerName?: string | null;
    franchiseId?: string | null;
    participantId?: string | null;
    actorName?: string | null;
    isAi: boolean;
    previousAmount?: number | null;
    amount?: number | null;
    sequenceInLot?: number | null;
    message: string;
    metadata?: Record<string, unknown> | null;
  }) => void;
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
  'room:acknowledge_rules': (
    payload: { acknowledged: boolean },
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
  'room:start_auction': (
    payloadOrAck?:
      | { setCode?: string; requirePoolIntro?: boolean }
      | ((res: SocketAck) => void),
    ack?: (res: SocketAck) => void
  ) => void;
  'auction:sync': (ack?: (res: AuctionSocketAck) => void) => void;
  'auction:place_bid': (
    payload: { expectedAmount?: number },
    ack?: (res: AuctionSocketAck) => void
  ) => void;
  'auction:pass': (ack?: (res: AuctionSocketAck) => void) => void;
  'auction:next_player': (ack?: (res: AuctionSocketAck) => void) => void;
  'auction:enter_set': (
    payload: { setCode: string; requirePoolIntro?: boolean },
    ack?: (res: AuctionSocketAck) => void
  ) => void;
  'auction:reauction': (
    payloadOrAck?: { requirePoolIntro?: boolean } | ((res: AuctionSocketAck) => void),
    ack?: (res: AuctionSocketAck) => void
  ) => void;
  'auction:start_pool_intro': (ack?: (res: AuctionSocketAck) => void) => void;
  'auction:complete_pool_intro': (ack?: (res: AuctionSocketAck) => void) => void;
  'auction:pause': (ack?: (res: AuctionSocketAck) => void) => void;
  'auction:resume': (ack?: (res: AuctionSocketAck) => void) => void;
}
