import type { PublicPlayerRecord } from '@/lib/services/player-service';
import type {
  CreatePlayerInput,
  PlayerFilterInput,
  UpdatePlayerInput,
} from '@/lib/validation/players';

export class PlayerApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string = 'API_ERROR') {
    super(message);
    this.name = 'PlayerApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new PlayerApiError(
      data?.error || 'Request failed. Please try again.',
      response.status,
      data?.code || 'API_ERROR'
    );
  }
  return data as T;
}

export function fetchPlayersApi(filters: PlayerFilterInput = {}): Promise<{
  players: PublicPlayerRecord[];
  total: number;
  availableCount: number;
  page?: number;
  limit?: number;
}> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.nationality) params.set('nationality', filters.nationality);
  if (filters.role) params.set('role', filters.role);
  if (filters.setCode) params.set('setCode', filters.setCode);
  if (filters.cappedStatus) params.set('cappedStatus', filters.cappedStatus);
  if (filters.priceTier) params.set('priceTier', filters.priceTier);
  if (filters.availableOnly) params.set('available', 'true');
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));

  const query = params.toString();
  return requestJson(`/api/players${query ? `?${query}` : ''}`, {
    method: 'GET',
    cache: 'no-store',
  });
}

export function createPlayerApi(
  input: CreatePlayerInput
): Promise<{ player: PublicPlayerRecord }> {
  return requestJson('/api/players', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updatePlayerApi(
  id: string,
  updates: UpdatePlayerInput
): Promise<{ player: PublicPlayerRecord }> {
  return requestJson(`/api/players/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export function checkAdminSessionApi(): Promise<{ authenticated: boolean }> {
  return requestJson('/api/admin/session', {
    method: 'GET',
    cache: 'no-store',
  });
}

export function loginAdminSessionApi(
  adminKey: string
): Promise<{ authenticated: boolean }> {
  return requestJson('/api/admin/session', {
    method: 'POST',
    body: JSON.stringify({ adminKey }),
  });
}

export function logoutAdminSessionApi(): Promise<{ authenticated: boolean }> {
  return requestJson('/api/admin/session', {
    method: 'DELETE',
  });
}

export async function uploadPlayerImageApi(file: File): Promise<{
  ok: boolean;
  bucket: string;
  key: string;
  url: string;
  signedUrl: string;
}> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', 'players');

  const response = await fetch('/api/storage/upload', {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new PlayerApiError(
      data?.error || 'Image upload failed. Please try again.',
      response.status,
      data?.code || 'UPLOAD_ERROR'
    );
  }
  return data;
}
