import type { PublicRoomSnapshot } from './services/room-service';

const STORAGE_ACTIVE_ROOM_KEY = 'ipl_bidwars_room';

/**
 * Persists non-sensitive room configuration and franchise assignment to sessionStorage
 * when transitioning from the multiplayer lobby into the auction arena demo screen.
 * Never stores authentication credentials or session tokens.
 */
export function saveAuctionLaunchContext(
  room: PublicRoomSnapshot,
  participantId: string | null
): void {
  if (typeof window === 'undefined') return;
  const participant = room.participants.find((p) => p.id === participantId);

  try {
    sessionStorage.setItem(
      STORAGE_ACTIVE_ROOM_KEY,
      JSON.stringify({
        code: room.code,
        roomName: room.name,
        playerName: participant?.displayName || '',
        selectedFranchiseId: participant?.selectedFranchise || 'blr-titans',
        purse: room.purse,
        timer: room.timerSeconds,
        minSquad: room.minSquad,
        maxSquad: room.maxSquad,
        bidIncrement: room.bidIncrement,
        isHost: participant?.isHost ?? false,
        timestamp: Date.now(),
      })
    );
  } catch (err) {
    console.error('Failed to persist auction launch context:', err);
  }
}
