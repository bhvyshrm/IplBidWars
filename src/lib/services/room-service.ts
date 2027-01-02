import crypto from 'node:crypto';
import { asc, eq, and, ne } from 'drizzle-orm';
import { runDbOperation, type AppDatabase } from '@/db';
import {
  rooms,
  participants,
  auctionSessions,
  auctionFranchiseStates,
  type AiDifficulty,
  type GameMode,
  type RoomRow,
  type ParticipantRow,
  type RoomStatus,
} from '@/db/schema';
import {
  generateGuestSessionToken,
  hashSessionToken,
  signSocketToken,
  verifySessionTokenHash,
} from '@/lib/auth/guest-session';
import {
  initializeAuctionSessionInTx,
  type InitializeAuctionOptions,
} from '@/lib/services/auction-service';
import { recordGameplayEventSafe } from '@/lib/services/operations-service';
import {
  cleanDisplayName,
  normalizeDisplayName,
  normalizeRoomCode,
  type ConfigureAiFillInput,
  type CreateRoomInput,
  type JoinRoomInput,
  type UpdateRoomSettingsInput,
} from '@/lib/validation/rooms';
import {
  croresToInr,
  CURRENT_AUCTION_RULES_VERSION,
  getEffectiveRoomRulesVersion,
  isRulesVersionCurrent,
} from '@/lib/auction-rules';
import {
  FRANCHISE_CATALOG,
  normalizeFranchiseId,
  type FranchiseMetadata,
} from '@/lib/franchises';

// Unambiguous uppercase alphanumeric characters (excludes 0/O/1/I)
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 12;

export class RoomServiceError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly retryAfterMs?: number;

  constructor(
    code: string,
    message: string,
    status: number = 400,
    options?: { retryAfterMs?: number }
  ) {
    super(message);
    this.name = 'RoomServiceError';
    this.code = code;
    this.status = status;
    this.retryAfterMs = options?.retryAfterMs;
  }
}

export interface PublicParticipant {
  id: string;
  roomId: string;
  displayName: string;
  selectedFranchise: string | null;
  isReady: boolean;
  rulesAcknowledged: boolean;
  rulesAcknowledgedAt: string | null;
  acknowledgedRulesVersion: string | null;
  isHost: boolean;
  isOnline: boolean;
  isAi: boolean;
  aiIdentifier: string | null;
  aiDifficulty: AiDifficulty | null;
  participantStatus: string;
  joinedAt: string;
  lastSeenAt: string;
}

export interface PublicRoomSnapshot {
  id: string;
  code: string;
  name: string;
  hostParticipantId: string | null;
  status: RoomStatus;
  gameMode: GameMode;
  aiDifficulty: AiDifficulty | null;
  aiOpponentCount: number;
  maxParticipants: number;
  purse: number;
  purseInr: number;
  rulesVersion: string;
  minSquad: number;
  maxSquad: number;
  timerSeconds: number;
  bidIncrement: number;
  createdAt: string;
  updatedAt: string;
  participants: PublicParticipant[];
}

function serializeParticipant(
  row: ParticipantRow,
  effectiveRulesVersion: string
): PublicParticipant {
  const ackCurrent =
    row.rulesAcknowledged &&
    isRulesVersionCurrent(row.acknowledgedRulesVersion, effectiveRulesVersion);

  return {
    id: row.id,
    roomId: row.roomId,
    displayName: row.displayName,
    selectedFranchise: row.selectedFranchise,
    isReady: ackCurrent ? row.isReady : false,
    rulesAcknowledged: ackCurrent,
    rulesAcknowledgedAt: ackCurrent && row.rulesAcknowledgedAt
      ? row.rulesAcknowledgedAt.toISOString()
      : null,
    acknowledgedRulesVersion: ackCurrent
      ? row.acknowledgedRulesVersion ?? null
      : null,
    isHost: row.isHost,
    isOnline: row.isOnline,
    isAi: row.isAi,
    aiIdentifier: row.aiIdentifier ?? null,
    aiDifficulty: (row.aiDifficulty as AiDifficulty | null) ?? null,
    participantStatus: row.participantStatus,
    joinedAt: row.joinedAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
  };
}

export function serializeRoom(
  room: RoomRow,
  participantRows: ParticipantRow[]
): PublicRoomSnapshot {
  const effectiveRulesVersion = getEffectiveRoomRulesVersion(room.rulesVersion);
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    hostParticipantId: room.hostParticipantId,
    status: room.status,
    gameMode: (room.gameMode as GameMode) ?? 'multiplayer',
    aiDifficulty: (room.aiDifficulty as AiDifficulty | null) ?? null,
    aiOpponentCount: room.aiOpponentCount ?? 0,
    maxParticipants: room.maxParticipants,
    purse: room.virtualPurse,
    purseInr: room.virtualPurseInr,
    rulesVersion: effectiveRulesVersion,
    minSquad: room.minSquadSize,
    maxSquad: room.maxSquadSize,
    timerSeconds: room.auctionTimerDuration,
    bidIncrement: Number(room.bidIncrement),
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
    participants: participantRows.map((row) =>
      serializeParticipant(row, effectiveRulesVersion)
    ),
  };
}

export function generateRandomRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[crypto.randomInt(0, ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; cause?: { code?: string } };
  return record.code === '23505' || record.cause?.code === '23505';
}

type DbExecutor = Parameters<Parameters<AppDatabase['transaction']>[0]>[0] | AppDatabase;

export async function fetchRoomAndParticipants(
  executor: DbExecutor,
  roomId: string
): Promise<PublicRoomSnapshot> {
  const [room] = await executor.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) {
    throw new RoomServiceError('ROOM_NOT_FOUND', 'Room not found.', 404);
  }
  const participantRows = await executor
    .select()
    .from(participants)
    .where(eq(participants.roomId, room.id))
    .orderBy(asc(participants.joinedAt));

  return serializeRoom(room, participantRows);
}

async function lockRoomById(executor: DbExecutor, roomId: string): Promise<RoomRow> {
  const [room] = await executor
    .select()
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .for('update');

  if (!room) {
    throw new RoomServiceError('ROOM_NOT_FOUND', 'Room not found.', 404);
  }
  return room;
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

function buildAiParticipantValues(params: {
  roomId: string;
  franchise: FranchiseMetadata;
  difficulty: AiDifficulty;
  effectiveRulesVersion: string;
  now: Date;
  takenNormalizedNames: Set<string>;
}) {
  const displayName = buildUniqueAiDisplayName(
    params.franchise,
    params.takenNormalizedNames
  );
  return {
    roomId: params.roomId,
    displayName,
    normalizedDisplayName: normalizeDisplayName(displayName),
    selectedFranchise: params.franchise.id,
    isReady: true,
    rulesAcknowledged: true,
    rulesAcknowledgedAt: params.now,
    acknowledgedRulesVersion: params.effectiveRulesVersion,
    isHost: false,
    isOnline: true,
    isAi: true,
    aiIdentifier: `ai-${params.franchise.id}`,
    aiDifficulty: params.difficulty,
    participantStatus: 'active',
    sessionTokenHash: hashSessionToken(generateGuestSessionToken()),
  };
}

export async function configureMultiplayerAiFill(
  roomId: string,
  hostParticipantId: string,
  input: ConfigureAiFillInput
): Promise<PublicRoomSnapshot> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
        const room = await lockRoomById(tx, roomId);
        if (room.gameMode === 'single_player') {
          throw new RoomServiceError(
            'SINGLE_PLAYER_ROOM',
            'AI fill settings are only available for multiplayer lobbies.',
            409
          );
        }
        if (room.status !== 'waiting') {
          throw new RoomServiceError(
            'ROOM_LOCKED',
            'Computer (AI) teams can only be changed while the lobby is waiting.',
            409
          );
        }

        const roomParticipants = await tx
          .select()
          .from(participants)
          .where(eq(participants.roomId, room.id))
          .orderBy(asc(participants.joinedAt));

        const actor = roomParticipants.find((p) => p.id === hostParticipantId);
        if (
          !actor ||
          !actor.isHost ||
          room.hostParticipantId !== actor.id ||
          actor.participantStatus === 'left'
        ) {
          throw new RoomServiceError(
            'FORBIDDEN',
            'Only the room host can configure Computer (AI) teams.',
            403
          );
        }

        const difficulty: AiDifficulty =
          input.difficulty ?? (room.aiDifficulty as AiDifficulty | null) ?? 'medium';
        const effectiveRulesVersion = getEffectiveRoomRulesVersion(room.rulesVersion);
        const now = new Date();
        const maxTotal = Math.min(room.maxParticipants, FRANCHISE_CATALOG.length);

        const humanParticipants = roomParticipants.filter((p) => !p.isAi);
        const aiParticipants = roomParticipants.filter((p) => p.isAi);
        const occupiedFranchises = new Set(
          roomParticipants
            .map((p) => p.selectedFranchise)
            .filter((id): id is string => Boolean(id))
        );
        const takenNames = new Set(
          roomParticipants.map((p) => p.normalizedDisplayName)
        );

        let removedAiIds: string[] = [];
        const franchisesToAdd: FranchiseMetadata[] = [];

        if (input.mode === 'fill_remaining') {
          const slotsAvailable = Math.max(0, maxTotal - roomParticipants.length);
          const unoccupied = FRANCHISE_CATALOG.filter(
            (f) => !occupiedFranchises.has(f.id)
          );
          franchisesToAdd.push(...unoccupied.slice(0, slotsAvailable));
        } else if (input.mode === 'set_count') {
          const desired = input.aiCount ?? 0;
          const maxAllowedAi = Math.max(0, maxTotal - humanParticipants.length);
          if (desired < 0 || desired > maxAllowedAi) {
            throw new RoomServiceError(
              'INVALID_AI_COUNT',
              `AI team count must be between 0 and ${maxAllowedAi} for this room.`,
              400
            );
          }

          if (desired < aiParticipants.length) {
            const removeCount = aiParticipants.length - desired;
            const victims = aiParticipants.slice(aiParticipants.length - removeCount);
            removedAiIds = victims.map((v) => v.id);
          } else if (desired > aiParticipants.length) {
            const addCount = desired - aiParticipants.length;
            const unoccupied = FRANCHISE_CATALOG.filter(
              (f) => !occupiedFranchises.has(f.id)
            );
            franchisesToAdd.push(...unoccupied.slice(0, addCount));
          }
        } else if (input.mode === 'toggle_franchise') {
          const normalizedFranchise = normalizeFranchiseId(input.franchiseId);
          const franchiseMeta = FRANCHISE_CATALOG.find(
            (f) => f.id === normalizedFranchise
          );
          if (!franchiseMeta) {
            throw new RoomServiceError(
              'INVALID_FRANCHISE',
              'Invalid franchise selection.',
              400
            );
          }

          const existingOwner = roomParticipants.find(
            (p) => p.selectedFranchise === franchiseMeta.id
          );

          if (input.enabled) {
            if (existingOwner && !existingOwner.isAi) {
              throw new RoomServiceError(
                'FRANCHISE_TAKEN',
                `${franchiseMeta.shortName} is already claimed by ${existingOwner.displayName}.`,
                409
              );
            }
            if (!existingOwner) {
              if (roomParticipants.length >= maxTotal) {
                throw new RoomServiceError(
                  'ROOM_FULL',
                  'This room is already at maximum team capacity.',
                  409
                );
              }
              franchisesToAdd.push(franchiseMeta);
            }
          } else {
            if (existingOwner && !existingOwner.isAi) {
              throw new RoomServiceError(
                'FRANCHISE_HELD_BY_HUMAN',
                `${franchiseMeta.shortName} is managed by a human player and cannot be cleared as AI.`,
                409
              );
            }
            if (existingOwner && existingOwner.isAi) {
              removedAiIds = [existingOwner.id];
            }
          }
        }

        for (const id of removedAiIds) {
          await tx.delete(participants).where(eq(participants.id, id));
        }

        const removedSet = new Set(removedAiIds);
        const keptAiParticipants = aiParticipants.filter((p) => !removedSet.has(p.id));
        if (keptAiParticipants.length > 0) {
          await tx
            .update(participants)
            .set({
              aiDifficulty: difficulty,
              isReady: true,
              rulesAcknowledged: true,
              rulesAcknowledgedAt: now,
              acknowledgedRulesVersion: effectiveRulesVersion,
              isOnline: true,
              lastSeenAt: now,
            })
            .where(and(eq(participants.roomId, room.id), eq(participants.isAi, true)));
        }

        if (franchisesToAdd.length > 0) {
          const insertValues = franchisesToAdd.map((franchise) =>
            buildAiParticipantValues({
              roomId: room.id,
              franchise,
              difficulty,
              effectiveRulesVersion,
              now,
              takenNormalizedNames: takenNames,
            })
          );
          await tx.insert(participants).values(insertValues);
        }

        const finalAiCount = keptAiParticipants.length + franchisesToAdd.length;
        const nextUpdatedAt = new Date(
          Math.max(Date.now(), room.updatedAt.getTime() + 1)
        );
        await tx
          .update(rooms)
          .set({
            aiDifficulty: difficulty,
            aiOpponentCount: finalAiCount,
            updatedAt: nextUpdatedAt,
          })
          .where(eq(rooms.id, room.id));

        return fetchRoomAndParticipants(tx, room.id);
      }),
    { operationName: 'configure-multiplayer-ai-fill' }
  );
}

export async function createRoom(input: CreateRoomInput): Promise<{
  room: PublicRoomSnapshot;
  participantId: string;
  sessionToken: string;
  socketToken: string;
}> {
  const sessionToken = generateGuestSessionToken();
  const sessionTokenHash = hashSessionToken(sessionToken);

  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateRandomRoomCode();
    const purseInr = croresToInr(input.purse);
    const normalizedFranchise = input.franchiseId
      ? normalizeFranchiseId(input.franchiseId)
      : null;
    try {
      const result = await runDbOperation(
        (db) =>
          db.transaction(async (tx) => {
        const [createdRoom] = await tx
          .insert(rooms)
          .values({
            code,
            name: input.roomName,
            status: 'waiting',
            maxParticipants: input.maxParticipants,
            virtualPurse: input.purse,
            virtualPurseInr: purseInr,
            rulesVersion: CURRENT_AUCTION_RULES_VERSION,
            minSquadSize: input.minSquad,
            maxSquadSize: input.maxSquad,
            auctionTimerDuration: input.timerSeconds,
            bidIncrement: input.bidIncrement.toFixed(2),
          })
          .returning();

        const [hostParticipant] = await tx
          .insert(participants)
          .values({
            roomId: createdRoom.id,
            displayName: cleanDisplayName(input.hostName),
            normalizedDisplayName: normalizeDisplayName(input.hostName),
            selectedFranchise: normalizedFranchise,
            isReady: false,
            rulesAcknowledged: false,
            isHost: true,
            isOnline: true,
            sessionTokenHash,
          })
          .returning();

        const [updatedRoom] = await tx
          .update(rooms)
          .set({
            hostParticipantId: hostParticipant.id,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, createdRoom.id))
          .returning();

        return {
          room: serializeRoom(updatedRoom, [hostParticipant]),
          participantId: hostParticipant.id,
        };
      }),
        { operationName: 'create-room' }
      );

      await recordGameplayEventSafe({
        eventType: 'room_created',
        gameMode: 'multiplayer',
        roomId: result.room.id,
        message: `Multiplayer room #${result.room.code} created.`,
      });

      const socketToken = signSocketToken(result.participantId, result.room.id);
      return {
        ...result,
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
    'Unable to generate a unique room code. Please try again.',
    500
  );
}

export async function joinRoom(
  input: JoinRoomInput,
  existingSessionToken?: string | null
): Promise<{
  room: PublicRoomSnapshot;
  participantId: string;
  sessionToken: string;
  socketToken: string;
  rejoined: boolean;
}> {
  const normalizedCode = normalizeRoomCode(input.code);
  const cleanedName = cleanDisplayName(input.displayName);
  const normalizedName = normalizeDisplayName(input.displayName);

  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(rooms)
      .where(eq(rooms.code, normalizedCode))
      .for('update');

    if (!room) {
      throw new RoomServiceError(
        'ROOM_NOT_FOUND',
        `No auction room found with code #${normalizedCode}.`,
        404
      );
    }

    const currentParticipants = await tx
      .select()
      .from(participants)
      .where(eq(participants.roomId, room.id))
      .orderBy(asc(participants.joinedAt));

    // Check if the caller already holds a valid session in this room
    if (existingSessionToken) {
      const existingMember = currentParticipants.find((p) =>
        verifySessionTokenHash(existingSessionToken, p.sessionTokenHash)
      );
      if (existingMember) {
        if (existingMember.participantStatus === 'left') {
          throw new RoomServiceError(
            'FORBIDDEN',
            'You have left this auction room and cannot rejoin it.',
            403
          );
        }
        await tx
          .update(participants)
          .set({ isOnline: true, lastSeenAt: new Date() })
          .where(eq(participants.id, existingMember.id));

        const snapshot = await fetchRoomAndParticipants(tx, room.id);
        return {
          room: snapshot,
          participantId: existingMember.id,
          sessionToken: existingSessionToken,
          socketToken: signSocketToken(existingMember.id, room.id),
          rejoined: true,
        };
      }
    }

    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'This is a single-player session and cannot be joined as a multiplayer room.',
        403
      );
    }

    if (room.status !== 'waiting') {
      throw new RoomServiceError(
        'ROOM_ALREADY_STARTED',
        'This auction has already started and is no longer accepting new managers.',
        409
      );
    }

    const normalizedFranchise = input.franchiseId
      ? normalizeFranchiseId(input.franchiseId)
      : null;

    let activeParticipants = currentParticipants;
    let aiCountChanged = false;

    if (activeParticipants.length >= room.maxParticipants) {
      const aiCandidates = activeParticipants.filter((p) => p.isAi);
      if (aiCandidates.length === 0) {
        throw new RoomServiceError(
          'ROOM_FULL',
          'This room is full. Maximum participant capacity has been reached.',
          409
        );
      }
      const victimAi =
        (normalizedFranchise
          ? aiCandidates.find((p) => p.selectedFranchise === normalizedFranchise)
          : undefined) ?? aiCandidates[aiCandidates.length - 1];
      await tx.delete(participants).where(eq(participants.id, victimAi.id));
      activeParticipants = activeParticipants.filter((p) => p.id !== victimAi.id);
      aiCountChanged = true;
    }

    const nameConflict = activeParticipants.find(
      (p) => p.normalizedDisplayName === normalizedName
    );
    if (nameConflict) {
      throw new RoomServiceError(
        'NAME_TAKEN',
        `The manager name "${cleanedName}" is already taken in this room. Please choose another name.`,
        409
      );
    }

    if (normalizedFranchise) {
      const franchiseOwner = activeParticipants.find(
        (p) => p.selectedFranchise === normalizedFranchise
      );
      if (franchiseOwner) {
        if (franchiseOwner.isAi) {
          const occupiedByOthers = new Set(
            activeParticipants
              .filter((p) => p.id !== franchiseOwner.id)
              .map((p) => p.selectedFranchise)
              .filter((id): id is string => Boolean(id))
          );
          const replacement = FRANCHISE_CATALOG.find(
            (f) => f.id !== normalizedFranchise && !occupiedByOthers.has(f.id)
          );
          if (replacement) {
            const takenNames = new Set(
              activeParticipants
                .filter((p) => p.id !== franchiseOwner.id)
                .map((p) => p.normalizedDisplayName)
            );
            takenNames.add(normalizedName);
            const nextAiName = buildUniqueAiDisplayName(replacement, takenNames);
            await tx
              .update(participants)
              .set({
                selectedFranchise: replacement.id,
                displayName: nextAiName,
                normalizedDisplayName: normalizeDisplayName(nextAiName),
                aiIdentifier: `ai-${replacement.id}`,
                lastSeenAt: new Date(),
              })
              .where(eq(participants.id, franchiseOwner.id));
          } else {
            await tx
              .delete(participants)
              .where(eq(participants.id, franchiseOwner.id));
            activeParticipants = activeParticipants.filter(
              (p) => p.id !== franchiseOwner.id
            );
            aiCountChanged = true;
          }
        } else {
          throw new RoomServiceError(
            'FRANCHISE_TAKEN',
            'That franchise has already been claimed by another manager.',
            409
          );
        }
      }
    }

    const sessionToken = generateGuestSessionToken();
    const sessionTokenHash = hashSessionToken(sessionToken);

    try {
      const [inserted] = await tx
        .insert(participants)
        .values({
          roomId: room.id,
          displayName: cleanedName,
          normalizedDisplayName: normalizedName,
          selectedFranchise: normalizedFranchise,
          isReady: false,
          rulesAcknowledged: false,
          isHost: false,
          isOnline: true,
          sessionTokenHash,
        })
        .returning();

      const nextAiCount = aiCountChanged
        ? activeParticipants.filter((p) => p.isAi).length
        : room.aiOpponentCount;
      const nextUpdatedAt = new Date(
        Math.max(Date.now(), room.updatedAt.getTime() + 1)
      );
      await tx
        .update(rooms)
        .set({
          aiOpponentCount: nextAiCount,
          updatedAt: nextUpdatedAt,
        })
        .where(eq(rooms.id, room.id));

      const snapshot = await fetchRoomAndParticipants(tx, room.id);
      return {
        room: snapshot,
        participantId: inserted.id,
        sessionToken,
        socketToken: signSocketToken(inserted.id, room.id),
        rejoined: false,
      };
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new RoomServiceError(
          'JOIN_CONFLICT',
          'That manager name or franchise was just claimed. Please try again.',
          409
        );
      }
      throw err;
    }
  }),
    { operationName: 'join-room' }
  );
}

export async function getRoomByCode(
  code: string,
  sessionToken?: string | null
): Promise<{
  room: PublicRoomSnapshot;
  currentParticipantId: string | null;
  matchedLeftParticipant: boolean;
}> {
  const normalizedCode = normalizeRoomCode(code);

  const { room, participantRows } = await runDbOperation(
    async (db) => {
      const [foundRoom] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.code, normalizedCode));

      if (!foundRoom) {
        throw new RoomServiceError(
          'ROOM_NOT_FOUND',
          `No auction room found with code #${normalizedCode}.`,
          404
        );
      }

      const rows = await db
        .select()
        .from(participants)
        .where(eq(participants.roomId, foundRoom.id))
        .orderBy(asc(participants.joinedAt));

      return { room: foundRoom, participantRows: rows };
    },
    { operationName: 'get-room-by-code' }
  );

  let currentParticipantId: string | null = null;
  let matchedLeftParticipant = false;
  if (sessionToken) {
    const matched = participantRows.find((p) =>
      verifySessionTokenHash(sessionToken, p.sessionTokenHash)
    );
    if (matched) {
      if (matched.participantStatus === 'left') {
        matchedLeftParticipant = true;
      } else {
        currentParticipantId = matched.id;
      }
    }
  }

  return {
    room: serializeRoom(room, participantRows),
    currentParticipantId,
    matchedLeftParticipant,
  };
}

export async function authenticateRoomParticipant(
  roomCode: string,
  sessionToken: string | null | undefined
): Promise<{ room: RoomRow; participant: ParticipantRow }> {
  if (!sessionToken) {
    throw new RoomServiceError(
      'UNAUTHORIZED',
      'You must join this room before performing this action.',
      401
    );
  }

  const normalizedCode = normalizeRoomCode(roomCode);
  const { room, participantRows } = await runDbOperation(
    async (db) => {
      const [foundRoom] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.code, normalizedCode));

      if (!foundRoom) {
        throw new RoomServiceError('ROOM_NOT_FOUND', 'Room not found.', 404);
      }

      const rows = await db
        .select()
        .from(participants)
        .where(eq(participants.roomId, foundRoom.id));

      return { room: foundRoom, participantRows: rows };
    },
    { operationName: 'authenticate-room-participant' }
  );

  const participant = participantRows.find((p) =>
    verifySessionTokenHash(sessionToken, p.sessionTokenHash)
  );

  if (!participant) {
    throw new RoomServiceError(
      'UNAUTHORIZED',
      'Your room session is invalid or you are no longer a participant in this room.',
      401
    );
  }

  if (participant.participantStatus === 'left') {
    throw new RoomServiceError(
      'FORBIDDEN',
      'You have left this auction room and cannot perform this action.',
      403
    );
  }

  return { room, participant };
}

export async function verifyParticipantMembershipById(
  roomId: string,
  participantId: string
): Promise<{ room: RoomRow; participant: ParticipantRow }> {
  return runDbOperation(
    async (db) => {
      const [row] = await db
        .select({
          room: rooms,
          participant: participants,
        })
        .from(rooms)
        .leftJoin(
          participants,
          and(
            eq(participants.roomId, rooms.id),
            eq(participants.id, participantId)
          )
        )
        .where(eq(rooms.id, roomId));

      if (!row?.room) {
        throw new RoomServiceError('ROOM_NOT_FOUND', 'Room not found.', 404);
      }

      if (row.room.gameMode === 'single_player') {
        throw new RoomServiceError(
          'SINGLE_PLAYER_ROOM',
          'Single-player sessions cannot be accessed through multiplayer sockets.',
          403
        );
      }

      if (!row.participant) {
        throw new RoomServiceError(
          'UNAUTHORIZED',
          'Participant is not a member of this room.',
          401
        );
      }

      if (row.participant.participantStatus === 'left') {
        throw new RoomServiceError(
          'FORBIDDEN',
          'You have left this auction room and can no longer access it.',
          403
        );
      }

      return { room: row.room, participant: row.participant };
    },
    { operationName: 'verify-participant-membership' }
  );
}

export async function selectFranchise(
  roomId: string,
  participantId: string,
  franchiseId: string
): Promise<PublicRoomSnapshot> {
  const normalizedFranchise = normalizeFranchiseId(franchiseId);
  if (!normalizedFranchise) {
    throw new RoomServiceError(
      'INVALID_FRANCHISE',
      'Invalid franchise selection.',
      400
    );
  }

  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const room = await lockRoomById(tx, roomId);
    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Multiplayer lobby actions are not permitted on single-player sessions.',
        409
      );
    }
    if (room.status !== 'waiting') {
      throw new RoomServiceError(
        'ROOM_LOCKED',
        'Franchises cannot be changed once the auction has started.',
        409
      );
    }

    const roomParticipants = await tx
      .select()
      .from(participants)
      .where(eq(participants.roomId, room.id));

    const actor = roomParticipants.find((p) => p.id === participantId);
    if (!actor) {
      throw new RoomServiceError(
        'UNAUTHORIZED',
        'You are not a participant in this room.',
        401
      );
    }
    if (actor.participantStatus === 'left') {
      throw new RoomServiceError(
        'FORBIDDEN',
        'You have left this auction room and cannot select a franchise.',
        403
      );
    }

    const existingOwner = roomParticipants.find(
      (p) => p.selectedFranchise === normalizedFranchise && p.id !== participantId
    );
    let aiReassignTarget: FranchiseMetadata | null = null;
    let deletedAi = false;
    if (existingOwner) {
      if (!existingOwner.isAi) {
        throw new RoomServiceError(
          'FRANCHISE_TAKEN',
          `That franchise is already claimed by ${existingOwner.displayName}.`,
          409
        );
      }

      // Vacate the AI bot's franchise first so swaps never hit unique constraint conflicts
      const occupiedByOthers = new Set(
        roomParticipants
          .filter((p) => p.id !== existingOwner.id && p.id !== actor.id)
          .map((p) => p.selectedFranchise)
          .filter((id): id is string => Boolean(id))
      );
      const preferredSwap = actor.selectedFranchise
        ? FRANCHISE_CATALOG.find(
            (f) =>
              f.id === actor.selectedFranchise &&
              f.id !== normalizedFranchise &&
              !occupiedByOthers.has(f.id)
          ) ?? null
        : null;
      aiReassignTarget =
        preferredSwap ??
        FRANCHISE_CATALOG.find(
          (f) => f.id !== normalizedFranchise && !occupiedByOthers.has(f.id)
        ) ??
        null;

      if (aiReassignTarget) {
        await tx
          .update(participants)
          .set({ selectedFranchise: null, lastSeenAt: new Date() })
          .where(eq(participants.id, existingOwner.id));
      } else {
        await tx
          .delete(participants)
          .where(eq(participants.id, existingOwner.id));
        deletedAi = true;
      }
    }

    const isChanging = actor.selectedFranchise !== normalizedFranchise;
    try {
      await tx
        .update(participants)
        .set({
          selectedFranchise: normalizedFranchise,
          isReady: isChanging ? false : actor.isReady,
          lastSeenAt: new Date(),
        })
        .where(eq(participants.id, actor.id));

      if (existingOwner && existingOwner.isAi && aiReassignTarget) {
        const takenNames = new Set(
          roomParticipants
            .filter((p) => p.id !== existingOwner.id)
            .map((p) => p.normalizedDisplayName)
        );
        const nextAiName = buildUniqueAiDisplayName(aiReassignTarget, takenNames);
        await tx
          .update(participants)
          .set({
            selectedFranchise: aiReassignTarget.id,
            displayName: nextAiName,
            normalizedDisplayName: normalizeDisplayName(nextAiName),
            aiIdentifier: `ai-${aiReassignTarget.id}`,
            lastSeenAt: new Date(),
          })
          .where(eq(participants.id, existingOwner.id));
      }
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new RoomServiceError(
          'FRANCHISE_TAKEN',
          'That franchise was just claimed by another manager.',
          409
        );
      }
      throw err;
    }

    const nextAiCount = deletedAi
      ? roomParticipants.filter((p) => p.isAi && p.id !== existingOwner?.id).length
      : room.aiOpponentCount;
    const nextUpdatedAt = new Date(
      Math.max(Date.now(), room.updatedAt.getTime() + 1)
    );
    await tx
      .update(rooms)
      .set({
        aiOpponentCount: nextAiCount,
        updatedAt: nextUpdatedAt,
      })
      .where(eq(rooms.id, room.id));

    return fetchRoomAndParticipants(tx, room.id);
  }),
    { operationName: 'select-franchise' }
  );
}

export async function acknowledgeRules(
  roomId: string,
  participantId: string,
  acknowledged: boolean
): Promise<PublicRoomSnapshot> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const room = await lockRoomById(tx, roomId);
    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Multiplayer lobby actions are not permitted on single-player sessions.',
        409
      );
    }
    if (room.status !== 'waiting') {
      throw new RoomServiceError(
        'ROOM_LOCKED',
        'Rules acknowledgement cannot be changed after the auction has started.',
        409
      );
    }

    const [actor] = await tx
      .select()
      .from(participants)
      .where(
        and(eq(participants.id, participantId), eq(participants.roomId, room.id))
      );

    if (!actor) {
      throw new RoomServiceError(
        'UNAUTHORIZED',
        'You are not a participant in this room.',
        401
      );
    }
    if (actor.participantStatus === 'left') {
      throw new RoomServiceError(
        'FORBIDDEN',
        'You have left this auction room and cannot acknowledge rules.',
        403
      );
    }

    const effectiveRulesVersion = getEffectiveRoomRulesVersion(room.rulesVersion);

    await tx
      .update(participants)
      .set({
        rulesAcknowledged: acknowledged,
        rulesAcknowledgedAt: acknowledged ? new Date() : null,
        acknowledgedRulesVersion: acknowledged ? effectiveRulesVersion : null,
        isReady: acknowledged ? actor.isReady : false,
        lastSeenAt: new Date(),
      })
      .where(eq(participants.id, actor.id));

    await tx
      .update(rooms)
      .set({
        rulesVersion: effectiveRulesVersion,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, room.id));

    return fetchRoomAndParticipants(tx, room.id);
  }),
    { operationName: 'acknowledge-rules' }
  );
}

export async function toggleReady(
  roomId: string,
  participantId: string,
  explicitReady?: boolean
): Promise<PublicRoomSnapshot> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const room = await lockRoomById(tx, roomId);
    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Multiplayer lobby actions are not permitted on single-player sessions.',
        409
      );
    }
    if (room.status !== 'waiting') {
      throw new RoomServiceError(
        'ROOM_LOCKED',
        'Ready status cannot be changed after the auction has started.',
        409
      );
    }

    const [actor] = await tx
      .select()
      .from(participants)
      .where(
        and(eq(participants.id, participantId), eq(participants.roomId, room.id))
      );

    if (!actor) {
      throw new RoomServiceError(
        'UNAUTHORIZED',
        'You are not a participant in this room.',
        401
      );
    }
    if (actor.participantStatus === 'left') {
      throw new RoomServiceError(
        'FORBIDDEN',
        'You have left this auction room and cannot change ready status.',
        403
      );
    }

    const nextReady =
      typeof explicitReady === 'boolean' ? explicitReady : !actor.isReady;

    if (nextReady && !actor.selectedFranchise) {
      throw new RoomServiceError(
        'FRANCHISE_REQUIRED',
        'Select a franchise before marking yourself ready.',
        400
      );
    }

    if (
      nextReady &&
      (!actor.rulesAcknowledged ||
        !isRulesVersionCurrent(actor.acknowledgedRulesVersion, room.rulesVersion))
    ) {
      throw new RoomServiceError(
        'RULES_NOT_ACKNOWLEDGED',
        'You must read and acknowledge the auction rules before marking yourself ready.',
        400
      );
    }

    await tx
      .update(participants)
      .set({ isReady: nextReady, lastSeenAt: new Date() })
      .where(eq(participants.id, actor.id));

    await tx
      .update(rooms)
      .set({ updatedAt: new Date() })
      .where(eq(rooms.id, room.id));

    return fetchRoomAndParticipants(tx, room.id);
  }),
    { operationName: 'toggle-ready' }
  );
}

export async function updateRoomSettings(
  roomId: string,
  hostParticipantId: string,
  updates: UpdateRoomSettingsInput
): Promise<PublicRoomSnapshot> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const room = await lockRoomById(tx, roomId);
    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Multiplayer lobby actions are not permitted on single-player sessions.',
        409
      );
    }
    if (room.status !== 'waiting') {
      throw new RoomServiceError(
        'ROOM_LOCKED',
        'Room settings can only be modified while the lobby is waiting.',
        409
      );
    }

    const roomParticipants = await tx
      .select()
      .from(participants)
      .where(eq(participants.roomId, room.id));

    const actor = roomParticipants.find((p) => p.id === hostParticipantId);
    if (!actor || !actor.isHost || room.hostParticipantId !== actor.id || actor.participantStatus === 'left') {
      throw new RoomServiceError(
        'FORBIDDEN',
        'Only the room host can update room settings.',
        403
      );
    }

    const nextMaxParticipants = updates.maxParticipants ?? room.maxParticipants;
    if (nextMaxParticipants < roomParticipants.length) {
      throw new RoomServiceError(
        'INVALID_SETTINGS',
        `Maximum participants (${nextMaxParticipants}) cannot be lower than current managers (${roomParticipants.length}).`,
        400
      );
    }

    const nextMinSquad = updates.minSquad ?? room.minSquadSize;
    const nextMaxSquad = updates.maxSquad ?? room.maxSquadSize;
    if (nextMinSquad >= nextMaxSquad) {
      throw new RoomServiceError(
        'INVALID_SETTINGS',
        'Maximum squad size must be strictly greater than minimum squad size.',
        400
      );
    }

    const rulesChanged =
      (updates.purse !== undefined && updates.purse !== room.virtualPurse) ||
      (updates.minSquad !== undefined && updates.minSquad !== room.minSquadSize) ||
      (updates.maxSquad !== undefined && updates.maxSquad !== room.maxSquadSize) ||
      (updates.timerSeconds !== undefined &&
        updates.timerSeconds !== room.auctionTimerDuration) ||
      (updates.bidIncrement !== undefined &&
        updates.bidIncrement.toFixed(2) !== room.bidIncrement);

    const nextPurse = updates.purse ?? room.virtualPurse;
    const nextPurseInr = croresToInr(nextPurse);
    const nextRulesVersion = rulesChanged
      ? `${CURRENT_AUCTION_RULES_VERSION}-${Date.now()}`
      : room.rulesVersion;

    await tx
      .update(rooms)
      .set({
        name: updates.name ?? room.name,
        maxParticipants: nextMaxParticipants,
        virtualPurse: nextPurse,
        virtualPurseInr: nextPurseInr,
        rulesVersion: nextRulesVersion,
        minSquadSize: nextMinSquad,
        maxSquadSize: nextMaxSquad,
        auctionTimerDuration: updates.timerSeconds ?? room.auctionTimerDuration,
        bidIncrement:
          updates.bidIncrement !== undefined
            ? updates.bidIncrement.toFixed(2)
            : room.bidIncrement,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, room.id));

    if (rulesChanged) {
      // Reset ready and rules acknowledgement flags on human managers so they re-acknowledge updated rules
      await tx
        .update(participants)
        .set({
          isReady: false,
          rulesAcknowledged: false,
          rulesAcknowledgedAt: null,
          acknowledgedRulesVersion: null,
        })
        .where(and(eq(participants.roomId, room.id), eq(participants.isAi, false)));

      // Keep AI bots automatically ready and acknowledged on the new rules version
      await tx
        .update(participants)
        .set({
          isReady: true,
          rulesAcknowledged: true,
          rulesAcknowledgedAt: new Date(),
          acknowledgedRulesVersion: nextRulesVersion,
        })
        .where(and(eq(participants.roomId, room.id), eq(participants.isAi, true)));
    }

    return fetchRoomAndParticipants(tx, room.id);
  }),
    { operationName: 'update-room-settings' }
  );
}

export async function removeParticipant(
  roomId: string,
  hostParticipantId: string,
  targetParticipantId: string
): Promise<PublicRoomSnapshot> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const room = await lockRoomById(tx, roomId);
    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Multiplayer lobby actions are not permitted on single-player sessions.',
        409
      );
    }
    if (room.status !== 'waiting') {
      throw new RoomServiceError(
        'ROOM_LOCKED',
        'Participants cannot be removed once the auction has started.',
        409
      );
    }

    const roomParticipants = await tx
      .select()
      .from(participants)
      .where(eq(participants.roomId, room.id));

    const actor = roomParticipants.find((p) => p.id === hostParticipantId);
    if (!actor || !actor.isHost || room.hostParticipantId !== actor.id || actor.participantStatus === 'left') {
      throw new RoomServiceError(
        'FORBIDDEN',
        'Only the room host can remove participants.',
        403
      );
    }

    if (targetParticipantId === actor.id) {
      throw new RoomServiceError(
        'CANNOT_REMOVE_HOST',
        'The host cannot remove themselves. Use Leave Room instead.',
        400
      );
    }

    const target = roomParticipants.find((p) => p.id === targetParticipantId);
    if (!target) {
      throw new RoomServiceError(
        'PARTICIPANT_NOT_FOUND',
        'Target participant was not found in this room.',
        404
      );
    }

    await tx.delete(participants).where(eq(participants.id, target.id));
    const nextAiCount = target.isAi
      ? roomParticipants.filter((p) => p.isAi && p.id !== target.id).length
      : room.aiOpponentCount;
    const nextUpdatedAt = new Date(
      Math.max(Date.now(), room.updatedAt.getTime() + 1)
    );
    await tx
      .update(rooms)
      .set({
        aiOpponentCount: nextAiCount,
        updatedAt: nextUpdatedAt,
      })
      .where(eq(rooms.id, room.id));

    return fetchRoomAndParticipants(tx, room.id);
  }),
    { operationName: 'remove-participant' }
  );
}

export async function leaveRoom(
  roomId: string,
  participantId: string
): Promise<{
  roomClosed: boolean;
  room: PublicRoomSnapshot | null;
  newHostParticipantId: string | null;
}> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const room = await lockRoomById(tx, roomId);
    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Single-player sessions cannot be modified via multiplayer room leave.',
        403
      );
    }

    const roomParticipants = await tx
      .select()
      .from(participants)
      .where(eq(participants.roomId, room.id))
      .orderBy(asc(participants.joinedAt));

    const actor = roomParticipants.find((p) => p.id === participantId);
    if (!actor) {
      return {
        roomClosed: false,
        room: serializeRoom(room, roomParticipants),
        newHostParticipantId: room.hostParticipantId,
      };
    }

    const remaining = roomParticipants.filter((p) => p.id !== actor.id);

    // Soft-leave during active auction to preserve bid history and franchise state
    // (cascade delete triggers would otherwise delete auction_franchise_states and auction_bids)
    if (room.status === 'waiting') {
      await tx.delete(participants).where(eq(participants.id, actor.id));

      const remainingHumans = remaining.filter(
        (p) => !p.isAi && p.participantStatus !== 'left'
      );
      if (remaining.length === 0 || remainingHumans.length === 0) {
        await tx.delete(rooms).where(eq(rooms.id, room.id));
        return {
          roomClosed: true,
          room: null,
          newHostParticipantId: null,
        };
      }

      let nextHostId = room.hostParticipantId;
      if (actor.isHost || room.hostParticipantId === actor.id) {
        const promoted =
          remainingHumans.find((p) => p.isOnline) ?? remainingHumans[0];
        nextHostId = promoted.id;
        await tx
          .update(participants)
          .set({ isHost: false })
          .where(
            and(
              eq(participants.roomId, room.id),
              ne(participants.id, promoted.id),
              eq(participants.isHost, true)
            )
          );
        await tx
          .update(participants)
          .set({ isHost: true })
          .where(eq(participants.id, promoted.id));
      }

      const nextAiCount = actor.isAi
        ? remaining.filter((p) => p.isAi).length
        : room.aiOpponentCount;
      const nextUpdatedAt = new Date(
        Math.max(Date.now(), room.updatedAt.getTime() + 1)
      );
      await tx
        .update(rooms)
        .set({
          hostParticipantId: nextHostId,
          aiOpponentCount: nextAiCount,
          updatedAt: nextUpdatedAt,
        })
        .where(eq(rooms.id, room.id));

      const snapshot = await fetchRoomAndParticipants(tx, room.id);
      return {
        roomClosed: false,
        room: snapshot,
        newHostParticipantId: nextHostId,
      };
    } else {
      if (actor.participantStatus === 'left') {
        return {
          roomClosed: false,
          room: serializeRoom(room, roomParticipants),
          newHostParticipantId: room.hostParticipantId,
        };
      }

      const now = new Date();
      // Rotate session token hash so old cookies cannot authenticate after soft-leave
      const revokedTokenHash = hashSessionToken(generateGuestSessionToken());

      // Soft-leave: mark participant as left to preserve auction data
      await tx
        .update(participants)
        .set({
          participantStatus: 'left',
          isOnline: false,
          isHost: false,
          sessionTokenHash: revokedTokenHash,
          lastSeenAt: now,
        })
        .where(eq(participants.id, actor.id));

      const [activeSession] = await tx
        .select({ id: auctionSessions.id })
        .from(auctionSessions)
        .where(eq(auctionSessions.roomId, room.id));

      if (activeSession) {
        await tx
          .update(auctionFranchiseStates)
          .set({
            participantStatus: 'left',
            updatedAt: now,
          })
          .where(
            and(
              eq(auctionFranchiseStates.auctionSessionId, activeSession.id),
              eq(auctionFranchiseStates.participantId, actor.id)
            )
          );
      }

      let nextHostId = room.hostParticipantId;
      if (room.hostParticipantId === actor.id || actor.isHost) {
        const eligibleHumans = remaining.filter(
          (p) => !p.isAi && p.participantStatus !== 'left'
        );
        const promoted =
          eligibleHumans.find((p) => p.isOnline) ?? eligibleHumans[0] ?? null;

        if (promoted) {
          nextHostId = promoted.id;
          await tx
            .update(participants)
            .set({ isHost: false })
            .where(
              and(
                eq(participants.roomId, room.id),
                ne(participants.id, promoted.id),
                eq(participants.isHost, true)
              )
            );
          await tx
            .update(participants)
            .set({ isHost: true })
            .where(eq(participants.id, promoted.id));
        } else {
          nextHostId = null;
          await tx
            .update(participants)
            .set({ isHost: false })
            .where(
              and(
                eq(participants.roomId, room.id),
                eq(participants.isHost, true)
              )
            );
        }
      }

      const nextUpdatedAt = new Date(
        Math.max(Date.now(), room.updatedAt.getTime() + 1)
      );
      await tx
        .update(rooms)
        .set({
          hostParticipantId: nextHostId,
          updatedAt: nextUpdatedAt,
        })
        .where(eq(rooms.id, room.id));

      const snapshot = await fetchRoomAndParticipants(tx, room.id);
      return {
        roomClosed: false,
        room: snapshot,
        newHostParticipantId: nextHostId,
      };
    }
  }),
    { operationName: 'leave-room' }
  );
}

export async function startAuction(
  roomId: string,
  hostParticipantId: string,
  options?: InitializeAuctionOptions
): Promise<PublicRoomSnapshot> {
  const startedRoom = await runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const room = await lockRoomById(tx, roomId);
    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Single-player auctions are already initialized by their session.',
        409
      );
    }

    const roomParticipants = await tx
      .select()
      .from(participants)
      .where(eq(participants.roomId, room.id))
      .orderBy(asc(participants.joinedAt));

    const actor = roomParticipants.find((p) => p.id === hostParticipantId);
    if (!actor || !actor.isHost || room.hostParticipantId !== actor.id || actor.participantStatus === 'left') {
      throw new RoomServiceError(
        'FORBIDDEN',
        'Only the room host can start the auction.',
        403
      );
    }

    if (room.status !== 'waiting') {
      throw new RoomServiceError(
        'ROOM_ALREADY_STARTED',
        'This auction has already started.',
        409
      );
    }

    if (roomParticipants.length < 2) {
      throw new RoomServiceError(
        'MIN_PARTICIPANTS_REQUIRED',
        'At least 2 managers must join before starting the auction.',
        400
      );
    }

    if (roomParticipants.length > room.maxParticipants) {
      throw new RoomServiceError(
        'INVALID_SETTINGS',
        'Participant count exceeds room maximum.',
        400
      );
    }

    if (room.minSquadSize >= room.maxSquadSize) {
      throw new RoomServiceError(
        'INVALID_SETTINGS',
        'Room squad size configuration is invalid.',
        400
      );
    }

    const invalidUsername = roomParticipants.find(
      (p) => p.displayName.trim().length < 2
    );
    if (invalidUsername) {
      throw new RoomServiceError(
        'INVALID_USERNAME',
        'All participants must have a valid display username before starting.',
        400
      );
    }

    const missingFranchise = roomParticipants.find((p) => !p.selectedFranchise);
    if (missingFranchise) {
      throw new RoomServiceError(
        'FRANCHISE_REQUIRED',
        `${missingFranchise.displayName} must select a franchise before starting.`,
        400
      );
    }

    const franchiseSet = new Set(
      roomParticipants.map((p) => p.selectedFranchise)
    );
    if (franchiseSet.size !== roomParticipants.length) {
      throw new RoomServiceError(
        'DUPLICATE_FRANCHISE',
        'Each manager must have a unique franchise.',
        409
      );
    }

    const notAcknowledged = roomParticipants.filter(
      (p) =>
        !p.rulesAcknowledged ||
        !isRulesVersionCurrent(p.acknowledgedRulesVersion, room.rulesVersion)
    );
    if (notAcknowledged.length > 0) {
      throw new RoomServiceError(
        'RULES_NOT_ACKNOWLEDGED',
        `All participants must read and acknowledge the auction rules before starting (${notAcknowledged.map((p) => p.displayName).join(', ')} pending).`,
        400
      );
    }

    const notReady = roomParticipants.filter((p) => !p.isReady);
    if (notReady.length > 0) {
      throw new RoomServiceError(
        'PARTICIPANTS_NOT_READY',
        `All managers must be ready before starting (${notReady.map((p) => p.displayName).join(', ')} not ready).`,
        400
      );
    }

    await initializeAuctionSessionInTx(
      tx,
      room,
      roomParticipants,
      actor.id,
      options
    );

    await tx
      .update(rooms)
      .set({
        status: 'starting',
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, room.id));

    return fetchRoomAndParticipants(tx, room.id);
  }),
    { operationName: 'start-auction' }
  );

  await recordGameplayEventSafe({
    eventType: 'auction_started',
    gameMode: 'multiplayer',
    roomId: startedRoom.id,
    message: `Multiplayer auction started for room #${startedRoom.code}.`,
  });

  return startedRoom;
}

export interface TransferHostOnDisconnectResult {
  transferred: boolean;
  reason?:
    | 'ROOM_NOT_FOUND'
    | 'SINGLE_PLAYER_ROOM'
    | 'ROOM_COMPLETED'
    | 'HOST_CHANGED'
    | 'HOST_ONLINE'
    | 'NO_ELIGIBLE_CANDIDATE';
  previousHostParticipantId: string | null;
  newHostParticipantId: string | null;
  room: PublicRoomSnapshot | null;
}

/**
 * Atomically transfers host ownership after the host's reconnect grace period expires.
 * Works across all non-completed multiplayer room statuses (`waiting` and `starting`,
 * covering active, paused, initializing, and set-completed auction sessions).
 * Enforces a strict single-host invariant inside a row-locked transaction.
 */
export async function transferHostOnDisconnect(
  roomId: string,
  expectedOldHostId: string
): Promise<TransferHostOnDisconnectResult> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
        const [room] = await tx
          .select()
          .from(rooms)
          .where(eq(rooms.id, roomId))
          .for('update');

        if (!room) {
          return {
            transferred: false,
            reason: 'ROOM_NOT_FOUND',
            previousHostParticipantId: null,
            newHostParticipantId: null,
            room: null,
          };
        }

        const roomParticipants = await tx
          .select()
          .from(participants)
          .where(eq(participants.roomId, room.id))
          .orderBy(asc(participants.joinedAt));

        const currentSnapshot = serializeRoom(room, roomParticipants);

        if (room.gameMode === 'single_player') {
          return {
            transferred: false,
            reason: 'SINGLE_PLAYER_ROOM',
            previousHostParticipantId: null,
            newHostParticipantId: room.hostParticipantId,
            room: currentSnapshot,
          };
        }

        if (room.status === 'completed') {
          return {
            transferred: false,
            reason: 'ROOM_COMPLETED',
            previousHostParticipantId: null,
            newHostParticipantId: room.hostParticipantId,
            room: currentSnapshot,
          };
        }

        if (room.hostParticipantId !== expectedOldHostId) {
          return {
            transferred: false,
            reason: 'HOST_CHANGED',
            previousHostParticipantId: null,
            newHostParticipantId: room.hostParticipantId,
            room: currentSnapshot,
          };
        }

        const oldHost = roomParticipants.find((p) => p.id === expectedOldHostId);
        if (oldHost && oldHost.isOnline && oldHost.participantStatus !== 'left') {
          return {
            transferred: false,
            reason: 'HOST_ONLINE',
            previousHostParticipantId: null,
            newHostParticipantId: room.hostParticipantId,
            room: currentSnapshot,
          };
        }

        const eligibleCandidates = roomParticipants.filter(
          (p) =>
            p.id !== expectedOldHostId &&
            !p.isAi &&
            p.participantStatus !== 'left' &&
            p.isOnline
        );

        const promoted = eligibleCandidates[0];
        if (!promoted) {
          return {
            transferred: false,
            reason: 'NO_ELIGIBLE_CANDIDATE',
            previousHostParticipantId: null,
            newHostParticipantId: room.hostParticipantId,
            room: currentSnapshot,
          };
        }

        // Demote every other participant so strictly one host exists
        await tx
          .update(participants)
          .set({ isHost: false })
          .where(
            and(
              eq(participants.roomId, room.id),
              ne(participants.id, promoted.id),
              eq(participants.isHost, true)
            )
          );

        await tx
          .update(participants)
          .set({ isHost: true })
          .where(eq(participants.id, promoted.id));

        const nextUpdatedAt = new Date(
          Math.max(Date.now(), room.updatedAt.getTime() + 1)
        );
        await tx
          .update(rooms)
          .set({
            hostParticipantId: promoted.id,
            updatedAt: nextUpdatedAt,
          })
          .where(eq(rooms.id, room.id));

        const updatedSnapshot = await fetchRoomAndParticipants(tx, room.id);
        return {
          transferred: true,
          previousHostParticipantId: expectedOldHostId,
          newHostParticipantId: promoted.id,
          room: updatedSnapshot,
        };
      }),
    { operationName: 'transfer-host-on-disconnect' }
  );
}

export async function setParticipantPresence(
  roomId: string,
  participantId: string,
  isOnline: boolean
): Promise<PublicRoomSnapshot | null> {
  return runDbOperation(
    async (db) => {
      const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
      if (!room) {
        return null;
      }

      const [existing] = await db
        .select()
        .from(participants)
        .where(
          and(eq(participants.id, participantId), eq(participants.roomId, roomId))
        );

      if (!existing || existing.participantStatus === 'left') {
        return null;
      }

      await db
        .update(participants)
        .set({
          isOnline,
          lastSeenAt: new Date(),
        })
        .where(eq(participants.id, participantId));

      const nextUpdatedAt = new Date(
        Math.max(Date.now(), room.updatedAt.getTime() + 1)
      );
      await db
        .update(rooms)
        .set({ updatedAt: nextUpdatedAt })
        .where(eq(rooms.id, roomId));

      return fetchRoomAndParticipants(db, roomId);
    },
    { operationName: 'set-participant-presence' }
  );
}
