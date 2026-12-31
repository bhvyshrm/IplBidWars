import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import {
  auctionFranchiseStates,
  auctionPlayers,
  auctionSessions,
  players,
  rooms,
} from '@/db/schema';
import {
  seedPlayerPool,
  validateSeededPlayerPool,
} from '@/db/seed-players';
import { OFFICIAL_AUCTION_SETS } from '@/lib/auction-rules';
import {
  createPlayer,
  getPlayerById,
  listPlayers,
  setPlayerAvailability,
  updatePlayer,
} from '@/lib/services/player-service';
import { getAuctionSessionByRoomCode } from '@/lib/services/auction-service';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import {
  GET as listPlayersRoute,
  POST as createPlayerRoute,
} from '@/app/api/players/route';
import { PATCH as updatePlayerRoute } from '@/app/api/players/[id]/route';
import { POST as adminLoginRoute } from '@/app/api/admin/session/route';
import { GET as getRoomAuctionRoute } from '@/app/api/rooms/[code]/auction/route';
import { ADMIN_SESSION_COOKIE_NAME } from '@/lib/auth/admin-auth';
import { getRoomCookieName } from '@/lib/auth/guest-session';

describe('Player Database, Seed Pool, Admin Auth & Auction Initialization', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;

  beforeEach(async () => {
    const setup = await setupTestDatabase({ seedPlayers: false });
    cleanupDb = setup.cleanup;
    db = setup.db;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  async function createReadyTwoPlayerRoom() {
    const host = await createRoom({
      hostName: 'HostCaptain',
      roomName: 'Championship Init Cup',
      maxParticipants: 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.5,
      franchiseId: 'blr-titans',
    });

    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'RivalManager',
    });
    await selectFranchise(host.room.id, guest.participantId, 'mum-strikers');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    return { host, guest };
  }

  it('1 & 2. Creates and retrieves players while preventing duplicates', async () => {
    const created = await createPlayer({
      fullName: 'Virat Kohli',
      nationality: 'India',
      age: 36,
      primaryRole: 'Batter',
      battingStyle: 'Right-hand bat',
      bowlingStyle: 'Right-arm medium',
      basePrice: 2.0,
      previousFranchise: null,
      profileImageUrl: null,
      stats: null,
      isAvailable: true,
    });

    expect(created.id).toBeTruthy();
    expect(created.isOverseas).toBe(false);
    expect(created.basePrice).toBe(2.0);
    expect(created.stats).toBeNull();

    const fetched = await getPlayerById(created.id);
    expect(fetched.fullName).toBe('Virat Kohli');

    // Duplicate with different casing/whitespace must be rejected
    await expect(
      createPlayer({
        fullName: '  virat   kohli ',
        nationality: 'India',
        primaryRole: 'Batter',
        battingStyle: 'Right-hand bat',
        bowlingStyle: null,
        basePrice: 2.0,
        previousFranchise: null,
        profileImageUrl: null,
        stats: null,
        isAvailable: true,
      })
    ).rejects.toMatchObject({ code: 'DUPLICATE_PLAYER', status: 409 });
  });

  it('3. Imports all 300 official players with exact sets, base prices, avatars, and idempotent seeding', async () => {
    const seed1 = await seedPlayerPool(db);
    expect(seed1.totalInFile).toBe(300);
    expect(seed1.inserted).toBe(300);

    // Re-running seed must be idempotent without creating duplicates
    const seed2 = await seedPlayerPool(db);
    expect(seed2.inserted).toBe(0);
    expect(seed2.updated).toBe(0);

    const validation = await validateSeededPlayerPool(db);
    expect(validation.isValid).toBe(true);
    expect(validation.totalPlayers).toBe(300);
    expect(validation.setOPrePopulatedCount).toBe(0);
    expect(validation.duplicatePlayerIds).toHaveLength(0);
    expect(validation.duplicateNames).toHaveLength(0);
    expect(validation.invalidBasePrices).toHaveLength(0);

    for (const setMeta of OFFICIAL_AUCTION_SETS) {
      if (setMeta.code === 'O') {
        expect(validation.setCounts['O'] ?? 0).toBe(0);
      } else {
        expect(validation.setCounts[setMeta.code]).toBe(setMeta.requiredCount);
      }
    }

    const allSeeded = await listPlayers();
    expect(allSeeded).toHaveLength(300);
    expect(
      allSeeded.every(
        (p) =>
          p.avatarId &&
          p.avatarConfig !== null &&
          [2.0, 1.0, 0.5].includes(p.basePrice) &&
          [20000000, 10000000, 5000000].includes(p.basePriceInr)
      )
    ).toBe(true);

    // Set M exclusively Indian A Spinners & Set P exclusively Indian A Wicketkeepers
    const setM = await listPlayers({ setCode: 'M' });
    expect(setM).toHaveLength(10);
    expect(
      setM.every((p) => p.playerTier === 'Indian A' && p.primaryRole === 'Spinner')
    ).toBe(true);

    const setP = await listPlayers({ setCode: 'P' });
    expect(setP).toHaveLength(10);
    expect(
      setP.every(
        (p) => p.playerTier === 'Indian A' && p.primaryRole === 'Wicketkeeper'
      )
    ).toBe(true);

    const bowlers = await listPlayers({ role: 'Bowler' });
    expect(bowlers.length).toBe(60);
    expect(bowlers.every((p) => p.primaryRole === 'Bowler')).toBe(true);

    const spinners = await listPlayers({ role: 'Spinner' });
    expect(spinners.length).toBe(60);

    const overseas = await listPlayers({ nationality: 'Overseas' });
    expect(overseas.length).toBe(105);
    expect(overseas.every((p) => p.isOverseas)).toBe(true);

    const indianWks = await listPlayers({
      nationality: 'Indian',
      role: 'Wicketkeeper',
    });
    expect(indianWks.length).toBe(20);
    expect(
      indianWks.every(
        (p) => !p.isOverseas && p.primaryRole === 'Wicketkeeper'
      )
    ).toBe(true);

    const searchRes = await listPlayers({ search: 'Bumrah' });
    expect(searchRes).toHaveLength(1);
    expect(searchRes[0].fullName).toBe('Jasprit Bumrah');
    expect(searchRes[0].playerCode).toBe('IPL-C-001');

    // Mark unavailable and verify availableOnly filter excludes them
    await setPlayerAvailability(searchRes[0].id, false);
    const availableOnlyRes = await listPlayers({
      search: 'Bumrah',
      availableOnly: true,
    });
    expect(availableOnlyRes).toHaveLength(0);
  });

  it('4, 9, 10, 11. Initializes auction session, stable player sequence, and franchise purses without deducting purse', async () => {
    await seedPlayerPool(db);
    const { host } = await createReadyTwoPlayerRoom();

    const startedRoom = await startAuction(host.room.id, host.participantId);
    expect(startedRoom.status).toBe('starting');

    const { session } = await getAuctionSessionByRoomCode(host.room.code);
    expect(session).not.toBeNull();
    expect(session!.status).toBe('active');
    expect(session!.currentLotSequence).toBe(1);
    expect(session!.initialPurse).toBe(120);
    expect(session!.maxSquadSize).toBe(25);
    expect(session!.players.length).toBe(session!.totalPlayers);
    expect(session!.totalPlayers).toBeGreaterThan(0);

    // 9. Franchise purses and squad counters initialized from room settings with 0 spent
    expect(session!.franchises).toHaveLength(2);
    for (const franchise of session!.franchises) {
      expect(franchise.initialPurse).toBe(120);
      expect(franchise.remainingPurse).toBe(120);
      expect(franchise.playersPurchased).toBe(0);
      expect(franchise.remainingSquadSlots).toBe(25);
    }

    // 10 & 11. Every auction player belongs to this session, has unique contiguous sequence numbers, first is active
    const seqNumbers = session!.players.map((p) => p.sequenceNumber);
    const uniqueSeqs = new Set(seqNumbers);
    const uniquePlayerIds = new Set(session!.players.map((p) => p.playerId));
    expect(uniqueSeqs.size).toBe(session!.totalPlayers);
    expect(uniquePlayerIds.size).toBe(session!.totalPlayers);
    expect(seqNumbers[0]).toBe(1);
    expect(seqNumbers[seqNumbers.length - 1]).toBe(session!.totalPlayers);
    expect(session!.players[0].status).toBe('active');
    expect(
      session!.players.slice(1).every((p) => p.status === 'upcoming')
    ).toBe(true);
    expect(
      session!.players.every((p) => p.auctionSessionId === session!.id)
    ).toBe(true);

    // Master player edits do not mutate already-initialized session base price
    const firstPlayer = session!.players[0];
    await updatePlayer(firstPlayer.playerId, { basePrice: 5.0 });
    const afterEdit = await getAuctionSessionByRoomCode(host.room.code);
    expect(afterEdit.session!.players[0].basePrice).toBe(firstPlayer.basePrice);

    // Auction GET API returns initialized DB session for authenticated active participant
    const hostCookie = `${getRoomCookieName(host.room.code)}=${host.sessionToken}`;
    const apiRes = await getRoomAuctionRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${host.room.code}/auction`, {
        headers: { cookie: hostCookie },
      }),
      { params: Promise.resolve({ code: host.room.code }) }
    );
    expect(apiRes.status).toBe(200);
    const apiBody = await apiRes.json();
    expect(apiBody.initialized).toBe(true);
    expect(apiBody.session.currentPlayer.playerId).toBe(firstPlayer.playerId);
  });

  it('5 & 6. Rejects non-host start and invalid room initialization', async () => {
    await seedPlayerPool(db);
    const { host, guest } = await createReadyTwoPlayerRoom();

    await expect(
      startAuction(host.room.id, guest.participantId)
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });

    await expect(
      startAuction('00000000-0000-0000-0000-000000000000', host.participantId)
    ).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND', status: 404 });
  });

  it('7. Handles empty player pool (and all-unavailable pool) cleanly without starting room', async () => {
    const { host } = await createReadyTwoPlayerRoom();

    // No players in DB -> fails cleanly with EMPTY_PLAYER_POOL
    await expect(
      startAuction(host.room.id, host.participantId)
    ).rejects.toMatchObject({ code: 'EMPTY_PLAYER_POOL', status: 400 });

    const [roomRow] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, host.room.id));
    expect(roomRow.status).toBe('waiting');

    const sessions = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(sessions).toHaveLength(0);

    // Add one player marked unavailable -> still fails
    await createPlayer({
      fullName: 'Unavailable Player',
      nationality: 'India',
      primaryRole: 'Batter',
      battingStyle: 'Right-hand bat',
      bowlingStyle: null,
      basePrice: 0.5,
      previousFranchise: null,
      profileImageUrl: null,
      stats: null,
      isAvailable: false,
    });

    await expect(
      startAuction(host.room.id, host.participantId)
    ).rejects.toMatchObject({ code: 'EMPTY_PLAYER_POOL', status: 400 });
  });

  it('8. Prevents duplicate initialization sequentially and under concurrent start calls', async () => {
    await seedPlayerPool(db);
    const { host } = await createReadyTwoPlayerRoom();

    const results = await Promise.allSettled([
      startAuction(host.room.id, host.participantId),
      startAuction(host.room.id, host.participantId),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
      code: 'ROOM_ALREADY_STARTED',
      status: 409,
    });

    const sessions = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(sessions).toHaveLength(1);
  });

  it('12. Rolls back entire database transaction on initialization failure', async () => {
    await seedPlayerPool(db);
    const { host } = await createReadyTwoPlayerRoom();

    await expect(
      startAuction(host.room.id, host.participantId, {
        beforeFinalizeForTest: () => {
          throw new Error('Simulated DB write failure mid-initialization');
        },
      })
    ).rejects.toThrow('Simulated DB write failure mid-initialization');

    const [roomRow] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, host.room.id));
    expect(roomRow.status).toBe('waiting');

    expect(
      await db
        .select()
        .from(auctionSessions)
        .where(eq(auctionSessions.roomId, host.room.id))
    ).toHaveLength(0);
    expect(await db.select().from(auctionPlayers)).toHaveLength(0);
    expect(await db.select().from(auctionFranchiseStates)).toHaveLength(0);
  });

  it('Enforces server-side administrator authentication for player creation and editing', async () => {
    // Unauthenticated POST is rejected with 401
    const unauthReq = new NextRequest('http://localhost:3000/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Unauthorized Player',
        nationality: 'India',
        primaryRole: 'Batter',
        battingStyle: 'Right-hand bat',
        basePrice: 1.0,
      }),
    });
    const unauthRes = await createPlayerRoute(unauthReq);
    expect(unauthRes.status).toBe(401);

    // Wrong admin key is rejected
    const badLoginRes = await adminLoginRoute(
      new NextRequest('http://localhost:3000/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminKey: 'wrong-key-attempt' }),
      })
    );
    expect(badLoginRes.status).toBe(401);

    // Valid admin login sets HttpOnly admin session cookie
    const goodLoginRes = await adminLoginRoute(
      new NextRequest('http://localhost:3000/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminKey: 'ipl-bidwars-local-dev-admin-key' }),
      })
    );
    expect(goodLoginRes.status).toBe(200);
    const adminCookie = goodLoginRes.cookies.get(ADMIN_SESSION_COOKIE_NAME);
    expect(adminCookie).toBeDefined();
    expect(adminCookie?.httpOnly).toBe(true);

    // Authenticated admin creates player
    const createRes = await createPlayerRoute(
      new NextRequest('http://localhost:3000/api/players', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `${ADMIN_SESSION_COOKIE_NAME}=${adminCookie!.value}`,
        },
        body: JSON.stringify({
          fullName: 'Suryakumar Yadav',
          nationality: 'India',
          primaryRole: 'Batter',
          battingStyle: 'Right-hand bat',
          basePrice: 2.0,
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const createdBody = await createRes.json();

    // Unauthenticated PATCH is rejected
    const unauthPatchRes = await updatePlayerRoute(
      new NextRequest(
        `http://localhost:3000/api/players/${createdBody.player.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isAvailable: false }),
        }
      ),
      { params: Promise.resolve({ id: createdBody.player.id }) }
    );
    expect(unauthPatchRes.status).toBe(401);

    // Authenticated admin marks unavailable
    const authPatchRes = await updatePlayerRoute(
      new NextRequest(
        `http://localhost:3000/api/players/${createdBody.player.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${adminCookie!.value}`,
          },
          body: JSON.stringify({ isAvailable: false }),
        }
      ),
      { params: Promise.resolve({ id: createdBody.player.id }) }
    );
    expect(authPatchRes.status).toBe(200);
    const patchedBody = await authPatchRes.json();
    expect(patchedBody.player.isAvailable).toBe(false);

    // GET /api/players supports filtering
    const listRes = await listPlayersRoute(
      new NextRequest('http://localhost:3000/api/players?search=Suryakumar')
    );
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.players).toHaveLength(1);
    expect(listBody.availableCount).toBe(0);

    // Check DB row count
    const allInDb = await db.select().from(players);
    expect(allInDb).toHaveLength(1);
  });
});
