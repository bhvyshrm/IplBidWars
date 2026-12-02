import type { AuctionStateSnapshot } from '@/lib/realtime/auction-types';
import type { PublicAuctionSessionSnapshot } from '@/lib/services/auction-service';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { CreateSinglePlayerSessionInput } from '@/lib/validation/single-player';
import { requestJson } from '@/lib/api/rooms-client';

export interface SinglePlayerSessionResponse {
  room: PublicRoomSnapshot;
  session: PublicAuctionSessionSnapshot;
  auction: AuctionStateSnapshot;
  currentParticipantId: string | null;
  socketToken?: string | null;
  redirectUrl?: string;
}

export interface SinglePlayerMutationResponse {
  ok: true;
  session: PublicAuctionSessionSnapshot;
  auction: AuctionStateSnapshot;
  resolvedOutcome?: {
    type: 'SOLD' | 'UNSOLD';
    playerId: string;
    playerName: string;
    price: number;
    winningFranchiseId?: string;
    addedToSetO?: boolean;
  };
}

export function createSinglePlayerSessionApi(
  input: CreateSinglePlayerSessionInput
): Promise<SinglePlayerSessionResponse> {
  return requestJson<SinglePlayerSessionResponse>('/api/single-player/sessions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchSinglePlayerSessionApi(
  code: string
): Promise<SinglePlayerSessionResponse> {
  return requestJson<SinglePlayerSessionResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}`,
    { method: 'GET', cache: 'no-store' }
  );
}

export function singlePlayerBidApi(
  code: string,
  expectedAmount?: number
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/bid`,
    {
      method: 'POST',
      body: JSON.stringify({ expectedAmount }),
    }
  );
}

export function singlePlayerPassApi(
  code: string
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/pass`,
    { method: 'POST', body: '{}' }
  );
}

export function singlePlayerResolveLotApi(
  code: string
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/resolve`,
    { method: 'POST', body: '{}' }
  );
}

export function singlePlayerNextPlayerApi(
  code: string
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/next`,
    { method: 'POST', body: '{}' }
  );
}

export function singlePlayerEnterSetApi(
  code: string,
  setCode: string
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/enter-set`,
    { method: 'POST', body: JSON.stringify({ setCode }) }
  );
}

export function singlePlayerReauctionApi(
  code: string
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/reauction`,
    { method: 'POST', body: '{}' }
  );
}

export function singlePlayerPauseApi(
  code: string,
  paused: boolean
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/pause`,
    { method: 'POST', body: JSON.stringify({ paused }) }
  );
}

export interface SinglePlayerAiTickResponse extends SinglePlayerMutationResponse {
  acted: boolean;
  reason: string;
}

export function singlePlayerAiTickApi(
  code: string,
  expectedStateVersion?: number
): Promise<SinglePlayerAiTickResponse> {
  return requestJson<SinglePlayerAiTickResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/ai-tick`,
    {
      method: 'POST',
      body: JSON.stringify(
        expectedStateVersion !== undefined ? { expectedStateVersion } : {}
      ),
    }
  );
}
