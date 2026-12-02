import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  participants,
  rooms,
  type AiDifficulty,
  type ParticipantRow,
  type RoomRow,
} from '@/db/schema';
import {
  CURRENT_AUCTION_RULES_VERSION,
  fisherYatesShuffle,
  INITIAL_PURSE_CRORES,
  INITIAL_PURSE_INR,
} from '@/lib/auction-rules';
import {
  generateGuestSessionToken,
  hashSessionToken,
  signSocketToken,
} from '@/lib/auth/guest-session';
import {
  FRANCHISE_CATALOG,
  normalizeFranchiseId,
  VALID_FRANCHISE_IDS,
  type FranchiseMetadata,
} from '@/lib/franchises';
import {
  getAuctionSessionByRoomCode,
  getAuctionSessionByRoomId,
  initializeAuctionSessionInTx,
  type PublicAuctionSessionSnapshot,
} from '@/lib/services/auction-service';
import { recordGameplayEventSafe } from '@/lib/services/operations-service';
import {
  authenticateRoomParticipant,
  fetchRoomAndParticipants,
  generateRandomRoomCode,
  getRoomByCode,
  isPgUniqueViolation,
  RoomServiceError,
  type PublicRoomSnapshot,
} from '@/lib/services/room-service';
import {
  cleanDisplayName,
  normalizeDisplayName,
  normalizeRoomCode,
} from '@/lib/validation/rooms';
import type { CreateSinglePlayerSessionInput } from '@/lib/validation/single-player';

const DEFAULT_MIN_SQUAD_SIZE = 15;
const DEFAULT_MAX_SQUAD_SIZE = 25;
const DEFAULT_TIMER_SECONDS = 15;
const DEFAULT_BID_INCREMENT = '0.10';

/**
 * Selects `aiCount` unique AI franchises from the 10-team IPL catalog,
 * strictly excluding `humanFranchiseId`.
 */
export function selectAiFranchises(
  humanFranchiseId: string,
  aiCount: number
): FranchiseMetadata[] {
  const normalizedHuman = normalizeFranchiseId(humanFranchiseId);
  if (!normalizedHuman || !VALID_FRANCHISE_IDS.has(normalizedHuman)) {
    throw new RoomServiceError(
      'INVALID_FRANCHISE',
      'Please select a valid IPL franchise.',
      400
    );
  }

  const remaining = FRANCHISE_CATALOG.filter((f) => f.id !== normalizedHuman);
  if (aiCount < 1 || aiCount > remaining.length) {
    throw new RoomServiceError(
      'INVALID_AI_COUNT',
      `AI opponent count must be between 1 and ${remaining.length}.`,
      400
    );
  }

  const shuffled = fisherYatesShuffle(remaining, (maxExclusive) =>
    crypto.randomInt(0, maxExclusive)
  );
  return shuffled.slice(0, aiCount);
}

function buildUniqueAiDisplayName(
  franchise: FranchiseMetadata,
  takenNormalizedNames: Set<string>
): string {
  const candidates = [
    `${franchise.shortName} AI`,
    `CPU ${franchise.shortName}`,
    `${franchise.shortName} Bot`,
  ];
  for (const candidate of candidates) {
    const normalized = normalizeDisplayName(candidate);
    if (!takenNormalizedNames.has(normalized)) {
      takenNormalizedNames.add(normalized);
      return candidate;
    }
  }
  let suffix = 2;
  while (true) {
    const fallback = `${franchise.shortName} AI ${suffix}`;
    const normalized = normalizeDisplayName(fallback);
    if (!takenNormalizedNames.has(normalized)) {
      takenNormalizedNames.add(normalized);
      return fallback;
    }
    suffix += 1;
  }
}

export interface CreateSinglePlayerSessionResult {
  room: PublicRoomSnapshot;
  session: PublicAuctionSessionSnapshot;
  participantId: string;
  sessionToken: string;
  socketToken: string;
}

/**
 * Creates a persistent single-player auction session in PostgreSQL:
 * - Creates a dedicated `single_player` room container with ₹100 Cr purse & standard IPL rules.
 * - Creates the human participant (host) and N unique AI participants (with AI identifiers & difficulty).
 * - Initializes the auction session, per-franchise purse/squad states, randomized starting set,
 *   and session-scoped `auction_players` referencing the master `players` catalog.
 */
export async function createSinglePlayerSession(
  input: CreateSinglePlayerSessionInput
): Promise<CreateSinglePlayerSessionResult> {
  const db = getDb();
  const normalizedHumanFranchise = normalizeFranchiseId(input.franchiseId);
  if (!normalizedHumanFranchise || !VALID_FRANCHISE_IDS.has(normalizedHumanFranchise)) {
    throw new RoomServiceError(
      'INVALID_FRANCHISE',
      'Invalid franchise selection.',
      400
    );
  }

  const aiFranchises = selectAiFranchises(
    normalizedHumanFranchise,
    input.aiOpponentCount
  );
  const humanCleanName = cleanDisplayName(input.playerName);
  const humanNormalizedName = normalizeDisplayName(input.playerName);
  const totalParticipants = 1 + aiFranchises.length;

  const sessionToken = generateGuestSessionToken();
  const sessionTokenHash = hashSessionToken(sessionToken);
  const humanFranchiseMeta = FRANCHISE_CATALOG.find(
    (f) => f.id === normalizedHumanFranchise
  );
  const roomTitle = humanFranchiseMeta
    ? `Solo Arena • ${humanFranchiseMeta.shortName} vs ${aiFranchises.length} AI`
    : `Solo Arena vs ${aiFranchises.length} AI`;

  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateRandomRoomCode();
    try {
      const txResult = await db.transaction(async (tx) => {
        const now = new Date();

        const [createdRoom] = await tx
          .insert(rooms)
          .values({
            code,
            name: roomTitle,
            status: 'waiting',
            gameMode: 'single_player',
            aiDifficulty: input.difficulty,
            aiOpponentCount: aiFranchises.length,
            maxParticipants: totalParticipants,
            virtualPurse: INITIAL_PURSE_CRORES,
            virtualPurseInr: INITIAL_PURSE_INR,
            rulesVersion: CURRENT_AUCTION_RULES_VERSION,
            minSquadSize: DEFAULT_MIN_SQUAD_SIZE,
            maxSquadSize: DEFAULT_MAX_SQUAD_SIZE,
            auctionTimerDuration: DEFAULT_TIMER_SECONDS,
            bidIncrement: DEFAULT_BID_INCREMENT,
          })
          .returning();

        const [humanParticipant] = await tx
          .insert(participants)
          .values({
            roomId: createdRoom.id,
            displayName: humanCleanName,
            normalizedDisplayName: humanNormalizedName,
            selectedFranchise: normalizedHumanFranchise,
            isReady: true,
            rulesAcknowledged: true,
            rulesAcknowledgedAt: now,
            acknowledgedRulesVersion: CURRENT_AUCTION_RULES_VERSION,
            isHost: true,
            isOnline: true,
            isAi: false,
            aiIdentifier: null,
            aiDifficulty: null,
            participantStatus: 'active',
            sessionTokenHash,
          })
          .returning();

        const takenNames = new Set<string>([humanNormalizedName]);
        const aiParticipantValues = aiFranchises.map((franchise, idx) => {
          const displayName = buildUniqueAiDisplayName(franchise, takenNames);
          return {
            roomId: createdRoom.id,
            displayName,
            normalizedDisplayName: normalizeDisplayName(displayName),
            selectedFranchise: franchise.id,
            isReady: true,
            rulesAcknowledged: true,
            rulesAcknowledgedAt: now,
            acknowledgedRulesVersion: CURRENT_AUCTION_RULES_VERSION,
            isHost: false,
            isOnline: true,
            isAi: true,
            aiIdentifier: `ai-${idx + 1}-${franchise.id}`,
            aiDifficulty: input.difficulty as AiDifficulty,
            participantStatus: 'active',
            sessionTokenHash: hashSessionToken(generateGuestSessionToken()),
          };
        });

        const insertedAiParticipants = await tx
          .insert(participants)
          .values(aiParticipantValues)
          .returning();

        const [updatedRoom] = await tx
          .update(rooms)
          .set({
            hostParticipantId: humanParticipant.id,
            updatedAt: now,
          })
          .where(eq(rooms.id, createdRoom.id))
          .returning();

        const allParticipants: ParticipantRow[] = [
          humanParticipant,
          ...insertedAiParticipants,
        ];

        await initializeAuctionSessionInTx(
          tx,
          updatedRoom,
          allParticipants,
          humanParticipant.id,
          { initialSetCode: input.initialSetCode }
        );

        await tx
          .update(rooms)
          .set({
            status: 'starting',
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, updatedRoom.id));

        const roomSnapshot = await fetchRoomAndParticipants(tx, updatedRoom.id);
        return {
          room: roomSnapshot,
          roomId: updatedRoom.id,
          participantId: humanParticipant.id,
        };
      });

      const sessionSnapshot = await getAuctionSessionByRoomId(txResult.roomId);
      if (!sessionSnapshot) {
        throw new RoomServiceError(
          'AUCTION_INIT_FAILED',
          'Single-player auction session could not be initialized.',
          500
        );
      }

      await recordGameplayEventSafe({
        eventType: 'auction_started',
        gameMode: 'single_player',
        aiDifficulty: input.difficulty,
        aiOpponentCount: aiFranchises.length,
        roomId: txResult.room.id,
        auctionSessionId: sessionSnapshot.id,
        message: `Single-player session started (${normalizedHumanFranchise} vs ${aiFranchises.length} AI, ${input.difficulty}).`,
      });

      const socketToken = signSocketToken(
        txResult.participantId,
        txResult.room.id
      );

      return {
        room: txResult.room,
        session: sessionSnapshot,
        participantId: txResult.participantId,
        sessionToken,
        socketToken,
      };
    } catch (err) {
      if (isPgUniqueViolation(err) && attempt < 9) {
        continue;
      }
      throw err;
    }
  }

  throw new RoomServiceError(
    'CODE_GENERATION_FAILED',
    'Unable to create a unique single-player session code. Please try again.',
    500
  );
}

/**
 * Loads an existing single-player session by room code, preserving state across refreshes
 * and browser reopenings.
 */
export async function getSinglePlayerSessionState(
  roomCode: string,
  sessionToken?: string | null
): Promise<{
  room: PublicRoomSnapshot;
  session: PublicAuctionSessionSnapshot;
  currentParticipantId: string | null;
  socketToken: string | null;
}> {
  const normalizedCode = normalizeRoomCode(roomCode);
  const { room, currentParticipantId } = await getRoomByCode(
    normalizedCode,
    sessionToken
  );

  if (room.gameMode !== 'single_player') {
    throw new RoomServiceError(
      'NOT_SINGLE_PLAYER_SESSION',
      'That room code belongs to a multiplayer room, not a single-player session.',
      400
    );
  }

  if (!currentParticipantId) {
    throw new RoomServiceError(
      'UNAUTHORIZED',
      'Authentication is required to access this single-player auction.',
      401
    );
  }

  const { session } = await getAuctionSessionByRoomCode(normalizedCode);
  if (!session) {
    throw new RoomServiceError(
      'AUCTION_NOT_INITIALIZED',
      'Single-player auction session was not found.',
      404
    );
  }

  const socketToken = currentParticipantId
    ? signSocketToken(currentParticipantId, room.id)
    : null;

  return {
    room,
    session,
    currentParticipantId,
    socketToken,
  };
}

/**
 * Authenticates the human manager of a single-player session via HttpOnly room cookie.
 */
export async function authenticateSinglePlayerHuman(
  roomCode: string,
  sessionToken: string | null | undefined
): Promise<{ room: RoomRow; participant: ParticipantRow }> {
  const { room, participant } = await authenticateRoomParticipant(
    roomCode,
    sessionToken
  );

  if (room.gameMode !== 'single_player') {
    throw new RoomServiceError(
      'NOT_SINGLE_PLAYER_SESSION',
      'This endpoint only supports single-player sessions.',
      400
    );
  }

  if (participant.isAi) {
    throw new RoomServiceError(
      'FORBIDDEN',
      'AI participants cannot perform human session actions.',
      403
    );
  }

  return { room, participant };
}
