/**
 * Best-effort HTTP bridge from Next.js API routes (e.g. on Vercel) to the persistent
 * Node.js Socket.IO service so REST mutations trigger immediate room-wide broadcasts.
 *
 * The database remains the authoritative source of truth.
 */
export async function emitInternalRoomEvent(
  roomId: string,
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  const baseUrl = process.env.SOCKET_SERVER_INTERNAL_URL?.trim();
  if (!baseUrl) {
    return;
  }

  const endpoint = `${baseUrl.replace(/\/$/, '')}/internal/emit`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (process.env.INTERNAL_API_SECRET) {
    headers['x-internal-secret'] = process.env.INTERNAL_API_SECRET;
  }

  try {
    await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ roomId, event, payload }),
      signal: AbortSignal.timeout(1500),
    });
  } catch (err) {
    // Non-fatal: Socket.IO reconnect/sync still reconciles from PostgreSQL
    console.warn('[realtime] Failed to notify Socket.IO server:', err);
  }
}
