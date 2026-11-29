import type {
  SetDetailPayload,
  SetOverviewCatalogPayload,
  SetOverviewPlayer,
} from '@/lib/set-overview';

export class SetApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string = 'API_ERROR') {
    super(message);
    this.name = 'SetApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new SetApiError(
      data?.error || 'Unable to load set data. Please try again.',
      response.status,
      data?.code || 'API_ERROR'
    );
  }
  return data as T;
}

export function fetchSetsOverviewApi(
  roomCode?: string,
  includePlayers: boolean = true
): Promise<
  SetOverviewCatalogPayload & {
    playersBySet?: Record<string, SetOverviewPlayer[]>;
  }
> {
  const params = new URLSearchParams();
  if (roomCode) params.set('roomCode', roomCode.toUpperCase());
  if (includePlayers) params.set('includePlayers', 'true');
  const query = params.toString();
  return requestJson(`/api/sets${query ? `?${query}` : ''}`);
}

export function fetchSetDetailApi(
  setCode: string,
  roomCode?: string
): Promise<SetDetailPayload> {
  const query = roomCode
    ? `?roomCode=${encodeURIComponent(roomCode.toUpperCase())}`
    : '';
  return requestJson<SetDetailPayload>(
    `/api/sets/${encodeURIComponent(setCode.toUpperCase())}${query}`
  );
}
