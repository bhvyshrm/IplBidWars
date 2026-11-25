import { Participant } from './types';
import { INITIAL_FRANCHISES } from './mock-data';

export interface RoomSettings {
  name: string;
  hostName: string;
  maxParticipants: number;
  purse: number; // in Crores, default 120
  minSquad: number; // default 15
  maxSquad: number; // default 25
  timerSeconds: number; // default 15
  bidIncrement: number; // in Crores, default 0.5
}

export interface RoomState {
  code: string;
  settings: RoomSettings;
  participants: Participant[];
  currentUserPlayerName: string;
  currentUserFranchiseId: string;
  isHost: boolean;
  createdAt: number;
}

const STORAGE_ROOMS_KEY = 'ipl_bidwars_rooms_v2';
const STORAGE_ACTIVE_ROOM_KEY = 'ipl_bidwars_room';

// Default Prototype Room Settings
export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  name: 'Premier Clash 2026',
  hostName: 'AuctioneerPro',
  maxParticipants: 10,
  purse: 120,
  minSquad: 15,
  maxSquad: 25,
  timerSeconds: 15,
  bidIncrement: 0.5,
};

export const DEMO_ROOM_CODES = ['BID2026', 'WARS26', 'IPL2026'];

/**
 * Generate a random 7-character room code: BID + 4 digits
 */
export function generateRoomCode(): string {
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `BID${randomNum}`;
}

/**
 * Creates default participants for a demo room based on mock participants
 */
function createDefaultParticipants(
  hostName: string,
  hostFranchiseId: string
): Participant[] {
  return [
    {
      id: 'user-host',
      username: hostName,
      isHost: true,
      franchiseId: hostFranchiseId,
      isReady: true,
      isOnline: true,
      pingMs: 24,
      avatarSeed: 'host',
    },
    {
      id: 'sim-01',
      username: 'RohitFanatic',
      isHost: false,
      franchiseId: 'mum-strikers',
      isReady: true,
      isOnline: true,
      pingMs: 38,
      avatarSeed: 'mum',
    },
    {
      id: 'sim-02',
      username: 'ThalaWhistle',
      isHost: false,
      franchiseId: 'che-royals',
      isReady: false,
      isOnline: true,
      pingMs: 42,
      avatarSeed: 'che',
    },
    {
      id: 'sim-03',
      username: 'KnightRider99',
      isHost: false,
      franchiseId: 'kol-knights',
      isReady: true,
      isOnline: true,
      pingMs: 30,
      avatarSeed: 'kol',
    },
  ];
}

/**
 * Reads all stored rooms from localStorage
 */
export function getAllRooms(): Record<string, RoomState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_ROOMS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Saves a room to localStorage and synchronizes with active session
 */
export function saveRoom(room: RoomState): void {
  if (typeof window === 'undefined') return;
  try {
    const all = getAllRooms();
    all[room.code] = room;
    localStorage.setItem(STORAGE_ROOMS_KEY, JSON.stringify(all));

    // Also persist active room in sessionStorage for backwards-compatible auction entrance
    sessionStorage.setItem(
      STORAGE_ACTIVE_ROOM_KEY,
      JSON.stringify({
        code: room.code,
        playerName: room.currentUserPlayerName,
        selectedFranchiseId: room.currentUserFranchiseId,
        purse: room.settings.purse,
        timer: room.settings.timerSeconds,
        minSquad: room.settings.minSquad,
        maxSquad: room.settings.maxSquad,
        bidIncrement: room.settings.bidIncrement,
        isHost: room.isHost,
        timestamp: Date.now(),
      })
    );
  } catch (e) {
    console.error('Failed to save room state:', e);
  }
}

/**
 * Retrieves a room by its code, automatically generating demo state if matching DEMO codes
 */
export function getRoom(code: string): RoomState {
  const cleanCode = (code || '').trim().toUpperCase();
  const all = getAllRooms();

  if (all[cleanCode]) {
    return all[cleanCode];
  }

  // Check if session storage has this room
  if (typeof window !== 'undefined') {
    try {
      const activeRaw = sessionStorage.getItem(STORAGE_ACTIVE_ROOM_KEY);
      if (activeRaw) {
        const parsed = JSON.parse(activeRaw);
        if (parsed.code === cleanCode) {
          const state: RoomState = {
            code: cleanCode,
            settings: {
              name: parsed.roomName || 'Grand Auction League 2026',
              hostName: parsed.playerName || 'AuctioneerPro',
              maxParticipants: 10,
              purse: parsed.purse || 120,
              minSquad: parsed.minSquad || 15,
              maxSquad: parsed.maxSquad || 25,
              timerSeconds: parsed.timer || 15,
              bidIncrement: parsed.bidIncrement || 0.5,
            },
            participants: createDefaultParticipants(
              parsed.playerName || 'AuctioneerPro',
              parsed.selectedFranchiseId || 'blr-titans'
            ),
            currentUserPlayerName: parsed.playerName || 'AuctioneerPro',
            currentUserFranchiseId: parsed.selectedFranchiseId || 'blr-titans',
            isHost: parsed.isHost !== false,
            createdAt: Date.now(),
          };
          saveRoom(state);
          return state;
        }
      }
    } catch {
      // ignore
    }
  }

  // Fallback demo room generator
  const isWars = cleanCode === 'WARS26';
  const roomName = isWars
    ? 'Premier Clash 2026'
    : cleanCode === 'IPL2026'
    ? 'Mega IPL War 2026'
    : 'Grand Auction League 2026';

  const defaultRoom: RoomState = {
    code: cleanCode || 'BID2026',
    settings: {
      ...DEFAULT_ROOM_SETTINGS,
      name: roomName,
    },
    participants: createDefaultParticipants('AuctioneerPro', 'blr-titans'),
    currentUserPlayerName: 'AuctioneerPro',
    currentUserFranchiseId: 'blr-titans',
    isHost: true,
    createdAt: Date.now(),
  };

  saveRoom(defaultRoom);
  return defaultRoom;
}

/**
 * Creates a brand new room and stores it
 */
export function createNewRoom(
  settings: Partial<RoomSettings>,
  hostFranchiseId: string
): RoomState {
  const code = generateRoomCode();
  const fullSettings: RoomSettings = {
    ...DEFAULT_ROOM_SETTINGS,
    ...settings,
  };

  const newRoom: RoomState = {
    code,
    settings: fullSettings,
    participants: [
      {
        id: 'user-host',
        username: fullSettings.hostName,
        isHost: true,
        franchiseId: hostFranchiseId,
        isReady: true,
        isOnline: true,
        pingMs: 20,
        avatarSeed: 'host',
      },
      {
        id: 'sim-01',
        username: 'RohitFanatic',
        isHost: false,
        franchiseId: 'mum-strikers',
        isReady: true,
        isOnline: true,
        pingMs: 35,
        avatarSeed: 'mum',
      },
    ],
    currentUserPlayerName: fullSettings.hostName,
    currentUserFranchiseId: hostFranchiseId,
    isHost: true,
    createdAt: Date.now(),
  };

  saveRoom(newRoom);
  return newRoom;
}

/**
 * Joins an existing room or creates an instance for the user
 */
export function joinExistingRoom(
  code: string,
  playerName: string,
  preferredFranchiseId?: string
): { success: boolean; room?: RoomState; error?: string } {
  const cleanCode = (code || '').trim().toUpperCase();

  if (!cleanCode) {
    return { success: false, error: 'Please enter a valid room code.' };
  }
  if (!playerName || !playerName.trim()) {
    return { success: false, error: 'Please enter your manager name.' };
  }

  const room = getRoom(cleanCode);

  // Pick an unassigned franchise if preferred is taken
  const claimedFranchiseIds = new Set(
    room.participants.map((p) => p.franchiseId).filter(Boolean)
  );

  let chosenFranchiseId = preferredFranchiseId;
  if (!chosenFranchiseId || claimedFranchiseIds.has(chosenFranchiseId)) {
    const available = INITIAL_FRANCHISES.filter((f) => !claimedFranchiseIds.has(f.id));
    chosenFranchiseId = available.length > 0 ? available[0].id : 'blr-titans';
  }

  // Check if player is already in participant list
  const existingIdx = room.participants.findIndex(
    (p) => p.username.toLowerCase() === playerName.trim().toLowerCase()
  );

  const updatedParticipants = [...room.participants];
  const participantId = `user-${Date.now()}`;

  if (existingIdx >= 0) {
    updatedParticipants[existingIdx] = {
      ...updatedParticipants[existingIdx],
      isOnline: true,
      franchiseId: chosenFranchiseId,
    };
  } else {
    if (updatedParticipants.length >= room.settings.maxParticipants) {
      return { success: false, error: 'Room has reached maximum capacity.' };
    }

    updatedParticipants.push({
      id: participantId,
      username: playerName.trim(),
      isHost: false,
      franchiseId: chosenFranchiseId,
      isReady: false,
      isOnline: true,
      pingMs: Math.floor(25 + Math.random() * 30),
      avatarSeed: chosenFranchiseId.slice(0, 3),
    });
  }

  const updatedRoom: RoomState = {
    ...room,
    participants: updatedParticipants,
    currentUserPlayerName: playerName.trim(),
    currentUserFranchiseId: chosenFranchiseId,
    isHost: false,
  };

  saveRoom(updatedRoom);
  return { success: true, room: updatedRoom };
}

/**
 * Synchronizes room state when starting auction and prepares for navigation
 */
export function prepareAuctionLaunch(room: RoomState): void {
  saveRoom(room);
  if (typeof window !== 'undefined') {
    sessionStorage.setItem(
      STORAGE_ACTIVE_ROOM_KEY,
      JSON.stringify({
        code: room.code,
        playerName: room.currentUserPlayerName,
        selectedFranchiseId: room.currentUserFranchiseId,
        purse: room.settings.purse,
        timer: room.settings.timerSeconds,
        minSquad: room.settings.minSquad,
        maxSquad: room.settings.maxSquad,
        bidIncrement: room.settings.bidIncrement,
        isHost: room.isHost,
        timestamp: Date.now(),
      })
    );
  }
}
