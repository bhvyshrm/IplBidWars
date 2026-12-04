import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { PublicAuctionSessionSnapshot } from '@/lib/services/auction-service';
import type {
  CreateRoomInput,
  JoinRoomInput,
  UpdateRoomSettingsInput,
} from '@/lib/validation/rooms';

export interface RoomApiResponse {
  room: PublicRoomSnapshot;
  currentParticipantId: string | null;
  socketToken: string | null;
  rejoined?: boolean;
  eligiblePlayerCount?: number;
}

export interface AuctionSessionApiResponse {
  initialized: boolean;
  session: PublicAuctionSessionSnapshot | null;
}

export class RoomApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string = 'API_ERROR') {
    super(message);
    this.name = 'RoomApiError';
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_REQUEST_TIMEOUT_MS = 25_000;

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
        'Server request timed out. Please check your connection and try again.',
        504,
        'REQUEST_TIMEOUT'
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
      data?.code || 'API_ERROR'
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

export function fetchRoomApi(code: string): Promise<RoomApiResponse> {
  return requestJson<RoomApiResponse>(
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
  setCode?: string
): Promise<{
  room: PublicRoomSnapshot;
  redirectUrl: string;
}> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/start`,
    { method: 'POST', body: JSON.stringify(setCode ? { setCode } : {}) }
  );
}

export function enterSetApi(
  code: string,
  setCode: string
): Promise<{
  ok: true;
  session: PublicAuctionSessionSnapshot;
}> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(code.toUpperCase())}/auction/enter-set`,
    { method: 'POST', body: JSON.stringify({ setCode }) }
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
