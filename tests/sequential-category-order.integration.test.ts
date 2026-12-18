import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionPlayers, players } from '@/db/schema';
import {
  compareSequentialPlayerOrder,
  MAIN_SET_CODES,
  OFFICIAL_AUCTION_SETS,
  parsePlayerCodeOrder,
} from '@/lib/auction-rules';
import { buildInitialDemoAuction } from '@/lib/demo-auction';
import { AUCTION_PLAYER_CATALOG } from '@/lib/player-catalog';
import {
  advanceNextPlayerInSession,
  enterSetInSession,
  getAuctionSessionByRoomCode,
  placeBidInSession,
  prepareInitialAuctionPlayers,
  reauctionLotInSession,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import {
  getSetDetailByCode,
  getSetOverviewCatalog,
} from '@/lib/services/set-service';
import {
  createSinglePlayerSession,
  getSinglePlayerSessionState,
} from '@/lib/services/single-player-service';

const EXPECTED_SET_SPECS: Record<
  string,
  {
    count: number;
    role: string;
    playerTier: string;
    isOverseas: boolean;
    category: string;
  }
> = {
  A: { count: 35, role: 'Batter', playerTier: 'Indian', isOverseas: false, category: 'Indian Batters' },
  B: { count: 25, role: 'Batter', playerTier: 'Overseas', isOverseas: true, category: 'Overseas Batters' },
  C: { count: 25, role: 'Bowler', playerTier: 'Indian', isOverseas: false, category: 'Indian Bowlers' },
  D: { count: 25, role: 'Bowler', playerTier: 'Overseas', isOverseas: true, category: 'Overseas Bowlers' },
  E: { count: 35, role: 'All-rounder', playerTier: 'Indian', isOverseas: false, category: 'Indian All-rounders' },
  F: { count: 25, role: 'All-rounder', playerTier: 'Overseas', isOverseas: true, category: 'Overseas All-rounders' },
  G: { count: 10, role: 'Wicketkeeper', playerTier: 'Indian', isOverseas: false, category: 'Indian Wicketkeepers' },
  H: { count: 10, role: 'Wicketkeeper', playerTier: 'Overseas', isOverseas: true, category: 'Overseas Wicketkeepers' },
  I: { count: 30, role: 'Spinner', playerTier: 'Indian', isOverseas: false, category: 'Indian Spinners' },
  J: { count: 20, role: 'Spinner', playerTier: 'Overseas', isOverseas: true, category: 'Overseas Spinners' },
  K: { count: 20, role: 'Batter', playerTier: 'Indian A', isOverseas: false, category: 'Indian A Batters' },
  L: { count: 10, role: 'Bowler', playerTier: 'Indian A', isOverseas: false, category: 'Indian A Bowlers' },
  M: { count: 10, role: 'Spinner', playerTier: 'Indian A', isOverseas: false, category: 'Indian A Spinners' },
  N: { count: 10, role: 'All-rounder', playerTier: 'Indian A', isOverseas: false, category: 'Indian A All-rounders' },
  P: { count: 10, role: 'Wicketkeeper', playerTier: 'Indian A', isOverseas: false, category: 'Indian A Wicketkeepers' },
};

describe('Player Category Integrity & Strict Sequential Order', () => {
  let db: AppDatabase;
  let cleanupDb: () => Promise<void>;

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    db = setup.db;
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  it('preserves all 15 categories, exact counts, role/nationality separation, and ascending player codes across catalog, DB, and Demo mode', async () => {
    // 1. Client catalog (300 players) in strict sequential A..P order
    expect(AUCTION_PLAYER_CATALOG).toHaveLength(300);
    expect(new Set(AUCTION_PLAYER_CATALOG.map((p) => p.playerCode)).size).toBe(300);

    let catalogOffset = 0;
    for (const setCode of MAIN_SET_CODES) {
      const spec = EXPECTED_SET_SPECS[setCode];
      const slice = AUCTION_PLAYER_CATALOG.slice(
        catalogOffset,
        catalogOffset + spec.count
      );
      expect(slice).toHaveLength(spec.count);
      for (let i = 0; i < spec.count; i++) {
        const expectedCode = `IPL-${setCode}-${String(i + 1).padStart(3, '0')}`;
        expect(slice[i].playerCode).toBe(expectedCode);
        expect(slice[i].setCode).toBe(setCode);
        expect(slice[i].setCategory).toBe(spec.category);
        expect(slice[i].playerTier).toBe(spec.playerTier);
        expect(slice[i].isOverseas).toBe(spec.isOverseas);
      }
      catalogOffset += spec.count;
    }

    // 2. Server set overview & detail for every single set A..P
    const overview = await getSetOverviewCatalog();
    expect(overview.totalCatalogPlayers).toBe(300);
    expect(overview.sets.map((s) => s.code)).toEqual([...MAIN_SET_CODES]);
    expect(overview.setO.totalUnsold).toBe(0);

    for (const setMeta of OFFICIAL_AUCTION_SETS) {
      if (setMeta.code === 'O') continue;
      const spec = EXPECTED_SET_SPECS[setMeta.code];
      const detail = await getSetDetailByCode(setMeta.code);
      expect(detail.players).toHaveLength(spec.count);
      expect(new Set(detail.players.map((p) => p.id)).size).toBe(spec.count);

      for (let i = 0; i < spec.count; i++) {
        const p = detail.players[i];
        const expectedCode = `IPL-${setMeta.code}-${String(i + 1).padStart(3, '0')}`;
        expect(p.playerCode).toBe(expectedCode);
        expect(p.setCode).toBe(setMeta.code);
        expect(p.setCategory).toBe(spec.category);
        expect(p.playerTier).toBe(spec.playerTier);
        expect(p.isOverseas).toBe(spec.isOverseas);
        const expectedUiRole =
          spec.role === 'All-rounder' ? 'All-Rounder' : spec.role;
        expect(p.role).toBe(expectedUiRole);
      }
    }

    // 3. Marquee Set MQ preserves 36 designated marquee players in sequential order without altering their original category
    const mqDetail = await getSetDetailByCode('MQ');
    expect(mqDetail.players).toHaveLength(36);
    expect(mqDetail.players.every((p) => p.auctionTier === 'MARQUEE')).toBe(true);
    expect(mqDetail.players.every((p) => p.setCode !== 'MQ')).toBe(true);
    for (let i = 1; i < mqDetail.players.length; i++) {
      expect(
        compareSequentialPlayerOrder(mqDetail.players[i - 1], mqDetail.players[i])
      ).toBeLessThan(0);
    }

    // 4. Demo mode preserves strict ascending sequence inside starting set (even with non-monotonic basePrices like IPL-A-034/035)
    const demoA = buildInitialDemoAuction('DEMO01', 'csk', 'A');
    const demoASlice = demoA.catalog.slice(0, 35);
    expect(demoASlice.map((p) => p.playerCode)).toEqual(
      Array.from({ length: 35 }, (_, i) => `IPL-A-${String(i + 1).padStart(3, '0')}`)
    );
    expect(demoA.auction.currentPlayerId).toBe('IPL-A-001');
  });

  it('auctions every category strictly sequentially (IPL-X-001..NNN), never shuffles across sessions, and preserves resume position', async () => {
    const dbPlayers = await db.select().from(players).orderBy(asc(players.playerCode));
    expect(dbPlayers).toHaveLength(300);

    // Verify prepareInitialAuctionPlayers for every individual starting set A..P
    for (const setCode of MAIN_SET_CODES) {
      const spec = EXPECTED_SET_SPECS[setCode];
      const prep1 = prepareInitialAuctionPlayers(dbPlayers, setCode);
      const prep2 = prepareInitialAuctionPlayers(dbPlayers, setCode);

      expect(prep1.startSetCode).toBe(setCode);
      expect(prep1.orderedPlayers).toHaveLength(300);
      expect(new Set(prep1.orderedPlayers.map((p) => p.id)).size).toBe(300);

      // Identical across repeated calls (no randomness)
      expect(prep1.orderedPlayers.map((p) => p.playerCode)).toEqual(
        prep2.orderedPlayers.map((p) => p.playerCode)
      );

      // First `spec.count` players belong strictly to `setCode` in ascending 001..N order
      const activeSlice = prep1.orderedPlayers.slice(0, spec.count);
      expect(activeSlice.map((p) => p.playerCode)).toEqual(
        Array.from(
          { length: spec.count },
          (_, i) => `IPL-${setCode}-${String(i + 1).padStart(3, '0')}`
        )
      );
      expect(activeSlice.every((p) => p.primaryRole === spec.role)).toBe(true);
      expect(activeSlice.every((p) => p.playerTier === spec.playerTier)).toBe(true);
      expect(activeSlice.every((p) => p.isOverseas === spec.isOverseas)).toBe(true);
    }

    // Verify live multiplayer session in Set A walks IPL-A-001 -> IPL-A-002 -> IPL-A-003 -> IPL-A-004 sequentially
    const host = await createRoom({
      hostName: 'OrderHost',
      roomName: 'Sequential Order Room',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'csk',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'OrderGuest',
    });
    await selectFranchise(host.room.id, guest.participantId, 'mi');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    await startAuction(host.room.id, host.participantId, { initialSetCode: 'A' });

    const seenCodes: string[] = [];
    // Lot 1: IPL-A-001 -> SOLD
    let snap = (await getAuctionSessionByRoomCode(host.room.code)).session!;
    expect(snap.currentPlayer?.playerCode).toBe('IPL-A-001');
    seenCodes.push(snap.currentPlayer!.playerCode!);
    await placeBidInSession(host.room.id, host.participantId);
    await resolveCurrentLotInSession(host.room.id);
    await advanceNextPlayerInSession(host.room.id, host.participantId);

    // Lot 2: IPL-A-002 -> UNSOLD -> Set O (originalSet = 'A', playerCode = 'IPL-A-002')
    snap = (await getAuctionSessionByRoomCode(host.room.code)).session!;
    expect(snap.currentPlayer?.playerCode).toBe('IPL-A-002');
    seenCodes.push(snap.currentPlayer!.playerCode!);
    await resolveCurrentLotInSession(host.room.id);

    snap = (await getAuctionSessionByRoomCode(host.room.code)).session!;
    expect(snap.setOUnSoldLog).toHaveLength(1);
    expect(snap.setOUnSoldLog[0].playerCode).toBe('IPL-A-002');
    expect(snap.setOUnSoldLog[0].originalSet).toBe('A');

    // Reauction IPL-A-002 cleanly, then sell it and advance
    await reauctionLotInSession(host.room.id, host.participantId);
    snap = (await getAuctionSessionByRoomCode(host.room.code)).session!;
    expect(snap.currentPlayer?.playerCode).toBe('IPL-A-002');
    await placeBidInSession(host.room.id, guest.participantId);
    await resolveCurrentLotInSession(host.room.id);
    await advanceNextPlayerInSession(host.room.id, host.participantId);

    // Lot 3: IPL-A-003 -> SOLD
    snap = (await getAuctionSessionByRoomCode(host.room.code)).session!;
    expect(snap.currentPlayer?.playerCode).toBe('IPL-A-003');
    seenCodes.push(snap.currentPlayer!.playerCode!);
    await placeBidInSession(host.room.id, host.participantId);
    await resolveCurrentLotInSession(host.room.id);
    await advanceNextPlayerInSession(host.room.id, host.participantId);

    // Lot 4: IPL-A-004 -> Refresh / resume preserves IPL-A-004 without repeating 001..003
    const resumed1 = (await getAuctionSessionByRoomCode(host.room.code)).session!;
    const resumed2 = (await getAuctionSessionByRoomCode(host.room.code)).session!;
    expect(resumed1.currentPlayer?.playerCode).toBe('IPL-A-004');
    expect(resumed2.currentPlayer?.playerCode).toBe('IPL-A-004');
    expect(seenCodes).toEqual(['IPL-A-001', 'IPL-A-002', 'IPL-A-003']);

    // Switching to Set B opens strictly at IPL-B-001
    const enterB = await enterSetInSession(host.room.id, host.participantId, 'B');
    expect(enterB.ok).toBe(true);
    if (enterB.ok) {
      expect(enterB.session.currentPlayer?.playerCode).toBe('IPL-B-001');
      const setBOrder = enterB.session.players
        .filter((p) => p.setCode === 'B')
        .map((p) => p.playerCode);
      expect(setBOrder).toEqual(
        Array.from({ length: 25 }, (_, i) => `IPL-B-${String(i + 1).padStart(3, '0')}`)
      );
    }

    // Switching back to Set A resumes strictly at IPL-A-004 (never repeating 001..003)
    const backToA = await enterSetInSession(host.room.id, host.participantId, 'A');
    expect(backToA.ok).toBe(true);
    if (backToA.ok) {
      expect(backToA.session.currentPlayer?.playerCode).toBe('IPL-A-004');
    }
  });

  it('orders single-player Marquee round sequentially followed by regular sets A..P without shuffling or duplicates', async () => {
    const sp1 = await createSinglePlayerSession({
      playerName: 'SeqManager1',
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });
    const sp2 = await createSinglePlayerSession({
      playerName: 'SeqManager2',
      franchiseId: 'mi',
      aiOpponentCount: 3,
      difficulty: 'hard',
      rulesAcknowledged: true,
    });

    // Two independent sessions must start in the exact same deterministic player sequence
    expect(sp1.session.currentSetCode).toBe('MQ');
    expect(sp1.session.players.map((p) => p.playerCode)).toEqual(
      sp2.session.players.map((p) => p.playerCode)
    );
    expect(sp1.session.players).toHaveLength(300);

    // First 36 players are all MARQUEE in ascending catalog order, while preserving their original setCode (A..J)
    const mqSlice = sp1.session.players.slice(0, 36);
    expect(mqSlice.every((p) => p.auctionTier === 'MARQUEE')).toBe(true);
    expect(mqSlice[0].playerCode).toBe('IPL-A-001');
    expect(mqSlice[0].setCode).toBe('A');
    for (let i = 1; i < mqSlice.length; i++) {
      expect(
        parsePlayerCodeOrder(mqSlice[i - 1].playerCode, mqSlice[i - 1].setCode).setOrder *
          1000 +
          parsePlayerCodeOrder(mqSlice[i - 1].playerCode, mqSlice[i - 1].setCode)
            .playerNumber
      ).toBeLessThan(
        parsePlayerCodeOrder(mqSlice[i].playerCode, mqSlice[i].setCode).setOrder *
          1000 +
          parsePlayerCodeOrder(mqSlice[i].playerCode, mqSlice[i].setCode).playerNumber
      );
    }

    // Remaining 264 players follow Set A..P strictly sequentially (e.g. Set A starts at IPL-A-010..035)
    const remaining = sp1.session.players.slice(36);
    expect(remaining).toHaveLength(264);
    const remainingSetA = remaining.filter((p) => p.setCode === 'A');
    expect(remainingSetA.map((p) => p.playerCode)).toEqual(
      Array.from({ length: 26 }, (_, i) => `IPL-A-${String(i + 10).padStart(3, '0')}`)
    );

    // Verify DB auction_players rows match sequence 1..300 and resume preserves currentPlayer
    const dbLots = await db
      .select()
      .from(auctionPlayers)
      .where(eq(auctionPlayers.auctionSessionId, sp1.session.id))
      .orderBy(asc(auctionPlayers.sequenceNumber));
    expect(dbLots).toHaveLength(300);

    await placeBidInSession(sp1.room.id, sp1.participantId);
    await resolveCurrentLotInSession(sp1.room.id);
    await advanceNextPlayerInSession(sp1.room.id, sp1.participantId);

    const resumed = await getSinglePlayerSessionState(
      sp1.room.code,
      sp1.sessionToken
    );
    expect(resumed.session.currentPlayer?.playerCode).toBe('IPL-A-002');
  });
});
