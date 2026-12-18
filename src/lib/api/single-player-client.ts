import type { AuctionStateSnapshot } from '@/lib/realtime/auction-types';
import type {
  CompactBidDelta,
  PublicAuctionSessionSnapshot,
} from '@/lib/services/auction-service';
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

export interface SinglePlayerCompactBidResponse {
  ok: true;
  compact: true;
  delta: CompactBidDelta;
  deduplicated?: boolean;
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
  expectedAmount?: number,
  requestId?: string,
  options?: { compact?: boolean }
): Promise<SinglePlayerMutationResponse | SinglePlayerCompactBidResponse> {
  return requestJson<SinglePlayerMutationResponse | SinglePlayerCompactBidResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/bid`,
    {
      method: 'POST',
      body: JSON.stringify({
        expectedAmount,
        ...(requestId ? { requestId } : {}),
        compact: options?.compact ?? true,
      }),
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
  setCode: string,
  requirePoolIntro = false
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/enter-set`,
    { method: 'POST', body: JSON.stringify({ setCode, requirePoolIntro }) }
  );
}

export function singlePlayerReauctionApi(
  code: string,
  requirePoolIntro = false
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/reauction`,
    { method: 'POST', body: JSON.stringify({ requirePoolIntro }) }
  );
}

export function singlePlayerStartPoolIntroApi(
  code: string
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/pool-intro/start`,
    { method: 'POST', body: '{}' }
  );
}

export function singlePlayerCompletePoolIntroApi(
  code: string
): Promise<SinglePlayerMutationResponse> {
  return requestJson<SinglePlayerMutationResponse>(
    `/api/single-player/${encodeURIComponent(code.toUpperCase())}/pool-intro/complete`,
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

export interface SinglePlayerAiTickResponse {
  ok: true;
  acted: boolean;
  reason: string;
  session?: PublicAuctionSessionSnapshot;
  auction?: AuctionStateSnapshot;
  nextAiActionAt?: string | null;
  serverNow?: string;
  resolvedOutcome?: SinglePlayerMutationResponse['resolvedOutcome'];
}

export interface SystemHealthResponse {
  ok: boolean;
  status: 'healthy' | 'degraded';
  dbStatus?: string;
  retryable?: boolean;
  coldStartRecovered?: boolean;
  readinessCode: string;
  diagnosticCategory?: string;
  database: 'connected' | 'unreachable';
  schemaReady: boolean;
  playerPoolReady: boolean;
  missingTablesCount: number;
  missingColumnsCount: number;
  playersCount: number;
  availablePlayersCount: number;
  message: string;
}

export async function fetchSystemHealthApi(
  forceRefresh = false
): Promise<SystemHealthResponse> {
  const url = forceRefresh ? '/api/health?refresh=true' : '/api/health';
  const res = await fetch(url, { method: 'GET', cache: 'no-store' });
  const data = (await res.json().catch(() => null)) as SystemHealthResponse | null;
  if (!data || typeof data.ok !== 'boolean') {
    throw new Error('Unable to verify database readiness from the server.');
  }
  return data;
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
