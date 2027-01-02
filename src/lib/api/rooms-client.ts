import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { PublicAuctionSessionSnapshot } from '@/lib/services/auction-service';
import type { AuctionStateSnapshot } from '@/lib/realtime/auction-types';
import type {
  ConfigureAiFillInput,
  CreateRoomInput,
  JoinRoomInput,
  UpdateRoomSettingsInput,
} from '@/lib/validation/rooms';

export interface SanitizedRoomPreview {
  code: string;
  status: PublicRoomSnapshot['status'];
  gameMode: PublicRoomSnapshot['gameMode'];
  participantCount: number;
  humanParticipantCount?: number;
  aiOpponentCount?: number;
  maxParticipants: number;
  participants: [];
  requiresAuth: true;
}

export interface RoomApiResponse {
  room: PublicRoomSnapshot;
  currentParticipantId: string | null;
  socketToken: string | null;
  rejoined?: boolean;
  eligiblePlayerCount?: number;
  requiresAuth?: false;
}

export interface SanitizedRoomApiResponse {
  room: SanitizedRoomPreview;
  currentParticipantId: null;
  socketToken: null;
  requiresAuth: true;
}

export type FetchRoomApiResponse = RoomApiResponse | SanitizedRoomApiResponse;

export function isSanitizedRoomPreview(
  room: PublicRoomSnapshot | SanitizedRoomPreview
): room is SanitizedRoomPreview {
  return 'requiresAuth' in room && room.requiresAuth === true;
}

export interface AuctionSessionApiResponse {
  initialized: boolean;
  session: PublicAuctionSessionSnapshot | null;
}

export class RoomApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly dbStatus?: string;
  public readonly retryable?: boolean;

  constructor(
    message: string,
    status: number,
    code: string = 'API_ERROR',
    options?: { dbStatus?: string; retryable?: boolean }
  ) {
    super(message);
    this.name = 'RoomApiError';
    this.status = status;
    this.code = code;
    this.dbStatus = options?.dbStatus;
    this.retryable = options?.retryable;
  }
}

export function isTransientApiError(err: unknown): boolean {
  if (err instanceof RoomApiError) {
    if (
      err.dbStatus === 'DATABASE_URL_INVALID' ||
      err.dbStatus === 'DB_QUOTA_EXCEEDED' ||
      err.code === 'DB_NOT_CONFIGURED' ||
      err.code === 'DB_SCHEMA_OUTDATED'
    ) {
      return false;
    }
    if (err.retryable === true || err.dbStatus === 'DB_COMPUTE_WAKING') {
      return true;
    }
    if (
      err.code === 'REQUEST_TIMEOUT' ||
      err.status === 503 ||
      err.status === 504 ||
      err.status === 502
    ) {
      return err.retryable !== false;
    }
    return false;
  }
  if (err instanceof TypeError) {
    const msg = err.message.toLowerCase();
    return msg.includes('fetch') || msg.includes('network');
  }
  return false;
}

const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const externalSignal = init?.signal;
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, DEFAULT_REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: controller.signal,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
    });
  } catch (err) {
    if (timedOut) {
      throw new RoomApiError(
        'Server request timed out while waiting for database wake-up. Please retry.',
        504,
        'REQUEST_TIMEOUT',
        { retryable: true }
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new RoomApiError(
      data?.error || 'Request failed. Please try again.',
      response.status,
      data?.code || 'API_ERROR',
      {
        dbStatus: typeof data?.dbStatus === 'string' ? data.dbStatus : undefined,
        retryable: typeof data?.retryable === 'boolean' ? data.retryable : undefined,
      }
    );
  }
  return data as T;
}

export function createRoomApi(input: CreateRoomInput): Promise<RoomApiResponse> {
  return requestJson<RoomApiResponse>('/api/rooms', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function joinRoomApi(input: JoinRoomInput): Promise<RoomApiResponse> {
  return requestJson<RoomApiResponse>('/api/rooms/join', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchRoomApi(code: string): Promise<FetchRoomApiResponse> {
  return requestJson<FetchRoomApiResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}`,
    { method: 'GET', cache: 'no-store' }
  );
}

export function fetchSocketTokenApi(code: string): Promise<{
  socketToken: string;
  participantId: string;
  roomId: string;
}> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/socket-token`,
    { method: 'GET', cache: 'no-store' }
  );
}

export function selectFranchiseApi(
  code: string,
  franchiseId: string
): Promise<RoomApiResponse> {
  return requestJson<RoomApiResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/franchise`,
    {
      method: 'PATCH',
      body: JSON.stringify({ franchiseId }),
    }
  );
}

export function toggleReadyApi(
  code: string,
  isReady?: boolean
): Promise<RoomApiResponse> {
  return requestJson<RoomApiResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/ready`,
    {
      method: 'PATCH',
      body: JSON.stringify({ isReady }),
    }
  );
}

export function acknowledgeRulesApi(
  code: string,
  acknowledged: boolean
): Promise<RoomApiResponse> {
  return requestJson<RoomApiResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/rules-ack`,
    {
      method: 'PATCH',
      body: JSON.stringify({ acknowledged }),
    }
  );
}

export function updateRoomSettingsApi(
  code: string,
  updates: UpdateRoomSettingsInput
): Promise<RoomApiResponse> {
  return requestJson<RoomApiResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/settings`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }
  );
}

export function removeParticipantApi(
  code: string,
  participantId: string
): Promise<RoomApiResponse> {
  return requestJson<RoomApiResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/participants/${encodeURIComponent(participantId)}`,
    { method: 'DELETE' }
  );
}

export function leaveRoomApi(code: string): Promise<{
  left: boolean;
  roomClosed: boolean;
}> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/leave`,
    { method: 'POST', body: '{}' }
  );
}

export function startAuctionApi(
  code: string,
  setCode?: string,
  requirePoolIntro = false
): Promise<{
  room: PublicRoomSnapshot;
  redirectUrl: string;
}> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/start`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...(setCode ? { setCode } : {}),
        ...(requirePoolIntro ? { requirePoolIntro: true } : {}),
      }),
    }
  );
}

export function enterSetApi(
  code: string,
  setCode: string,
  requirePoolIntro = false
): Promise<{
  ok: true;
  session: PublicAuctionSessionSnapshot;
}> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/enter-set`,
    { method: 'POST', body: JSON.stringify({ setCode, requirePoolIntro }) }
  );
}

export function startRoomPoolIntroApi(
  code: string
): Promise<{
  ok: true;
  session: PublicAuctionSessionSnapshot;
  auction: AuctionStateSnapshot;
}> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/pool-intro/start`,
    { method: 'POST', body: '{}' }
  );
}

export function completeRoomPoolIntroApi(
  code: string
): Promise<{
  ok: true;
  session: PublicAuctionSessionSnapshot;
  auction: AuctionStateSnapshot;
}> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/pool-intro/complete`,
    { method: 'POST', body: '{}' }
  );
}

export function fetchAuctionSessionApi(
  code: string
): Promise<AuctionSessionApiResponse> {
  return requestJson<AuctionSessionApiResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction`,
    { method: 'GET', cache: 'no-store' }
  );
}

export interface RoomAuctionMutationResponse {
  ok: true;
  session: PublicAuctionSessionSnapshot;
  auction: AuctionStateSnapshot;
  deduplicated?: boolean;
}

export function placeRoomBidApi(
  code: string,
  expectedAmount?: number,
  requestId?: string
): Promise<RoomAuctionMutationResponse> {
  return requestJson<RoomAuctionMutationResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/bid`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...(expectedAmount !== undefined ? { expectedAmount } : {}),
        ...(requestId ? { requestId } : {}),
      }),
    }
  );
}

export function passRoomLotApi(
  code: string
): Promise<RoomAuctionMutationResponse> {
  return requestJson<RoomAuctionMutationResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/pass`,
    { method: 'POST', body: '{}' }
  );
}

export function nextRoomPlayerApi(
  code: string
): Promise<RoomAuctionMutationResponse> {
  return requestJson<RoomAuctionMutationResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/next`,
    { method: 'POST', body: '{}' }
  );
}

export function pauseRoomAuctionApi(
  code: string,
  paused: boolean
): Promise<RoomAuctionMutationResponse> {
  return requestJson<RoomAuctionMutationResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/pause`,
    { method: 'POST', body: JSON.stringify({ paused }) }
  );
}

export function reauctionRoomLotApi(
  code: string,
  requirePoolIntro = false
): Promise<RoomAuctionMutationResponse> {
  return requestJson<RoomAuctionMutationResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/reauction`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...(requirePoolIntro ? { requirePoolIntro: true } : {}),
      }),
    }
  );
}

export function resolveRoomLotApi(
  code: string
): Promise<RoomAuctionMutationResponse> {
  return requestJson<RoomAuctionMutationResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/resolve`,
    { method: 'POST', body: '{}' }
  );
}

export function configureRoomAiFillApi(
  code: string,
  payload: ConfigureAiFillInput
): Promise<{
  ok: true;
  room: PublicRoomSnapshot;
}> {
  return requestJson<{ ok: true; room: PublicRoomSnapshot }>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/ai-fill`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export interface RoomAiTickResponse {
  ok: true;
  acted: boolean;
  reason: string;
  session?: PublicAuctionSessionSnapshot;
  auction?: AuctionStateSnapshot;
  nextAiActionAt?: string | null;
  serverNow?: string;
  resolvedOutcome?: {
    type: 'SOLD' | 'UNSOLD';
    playerId: string;
    playerName: string;
    price: number;
    winningFranchiseId?: string;
    addedToSetO?: boolean;
  };
}

export function triggerRoomAiTickApi(
  code: string,
  expectedStateVersion?: number
): Promise<RoomAiTickResponse> {
  return requestJson<RoomAiTickResponse>(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/ai-tick`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...(expectedStateVersion !== undefined ? { expectedStateVersion } : {}),
      }),
    }
  );
}
