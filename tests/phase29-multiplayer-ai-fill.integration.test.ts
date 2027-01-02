import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionFranchiseStates, auctionSessions, rooms } from '@/db/schema';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { calculateNextValidBid } from '@/lib/auction-rules';
import {
  acknowledgeRules,
  configureMultiplayerAiFill,
  createRoom,
  joinRoom,
  leaveRoom,
  selectFranchise,
  startAuction,
  toggleReady,
  updateRoomSettings,
} from '@/lib/services/room-service';
import { POST as aiFillRoute } from '@/app/api/rooms/[code]/ai-fill/route';
import { POST as aiTickRoute } from '@/app/api/rooms/[code]/auction/ai-tick/route';
import { POST as bidRoute } from '@/app/api/rooms/[code]/auction/bid/route';
import { POST as resolveRoute } from '@/app/api/rooms/[code]/auction/resolve/route';
import { GET as roomReadRoute } from '@/app/api/rooms/[code]/route';
import { GET as auctionReadRoute } from '@/app/api/rooms/[code]/auction/route';

describe('Phase 29 — Hybrid Multiplayer (Invited Friends + Computer/AI Fill)', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;
  let prevInternalUrl: string | undefined;

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
    db = setup.db;
    prevInternalUrl = process.env.SOCKET_SERVER_INTERNAL_URL;
    delete process.env.SOCKET_SERVER_INTERNAL_URL;
  });

  afterEach(async () => {
    if (prevInternalUrl === undefined) {
      delete process.env.SOCKET_SERVER_INTERNAL_URL;
    } else {
      process.env.SOCKET_SERVER_INTERNAL_URL = prevInternalUrl;
    }
    await cleanupDb();
  });

  it('supports fill_remaining, non-host rejection, human join eviction, franchise claim swap, and rules-change auto-ready', async () => {
    const host = await createRoom({
      hostName: 'HybridHost',
      roomName: 'Hybrid Clash',
      maxParticipants: 10,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'csk',
    });
    const friend1 = await joinRoom({
      code: host.room.code,
      displayName: 'FriendOne',
      franchiseId: 'mi',
    });

    const code = host.room.code;
    const params = { params: Promise.resolve({ code }) };
    const hostCookie = `${getRoomCookieName(code)}=${host.sessionToken}`;
    const friend1Cookie = `${getRoomCookieName(code)}=${friend1.sessionToken}`;

    // Non-host cannot configure AI fill
    const forbiddenRes = await aiFillRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/ai-fill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: friend1Cookie },
        body: JSON.stringify({ mode: 'fill_remaining', difficulty: 'hard' }),
      }),
      params
    );
    expect(forbiddenRes.status).toBe(403);

    // Host fills all remaining 8 IPL franchises with AI at hard difficulty
    const fillRes = await aiFillRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/ai-fill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: hostCookie },
        body: JSON.stringify({ mode: 'fill_remaining', difficulty: 'hard' }),
      }),
      params
    );
    expect(fillRes.status).toBe(200);
    const fillJson = await fillRes.json();
    expect(fillJson.ok).toBe(true);
    expect(fillJson.room.participants).toHaveLength(10);
    expect(fillJson.room.aiOpponentCount).toBe(8);
    expect(fillJson.room.aiDifficulty).toBe('hard');

    const aiBots = fillJson.room.participants.filter(
      (p: { isAi: boolean }) => p.isAi
    );
    expect(aiBots).toHaveLength(8);
    for (const bot of aiBots) {
      expect(bot.isReady).toBe(true);
      expect(bot.rulesAcknowledged).toBe(true);
      expect(bot.isHost).toBe(false);
      expect(bot.isOnline).toBe(true);
      expect(bot.aiDifficulty).toBe('hard');
      expect(bot.aiIdentifier).toBe(`ai-${bot.selectedFranchise}`);
    }

    // Unauthenticated invite preview still exposes open human capacity
    const previewRes = await roomReadRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}`, {
        method: 'GET',
      }),
      params
    );
    expect(previewRes.status).toBe(200);
    const previewJson = await previewRes.json();
    expect(previewJson.room.humanParticipantCount).toBe(2);
    expect(previewJson.room.aiOpponentCount).toBe(8);

    // 3rd human joins the full 10-team room requesting an AI-held franchise (rcb)
    const friend2 = await joinRoom({
      code,
      displayName: 'FriendTwo',
      franchiseId: 'rcb',
    });
    expect(friend2.room.participants).toHaveLength(10);
    expect(friend2.room.aiOpponentCount).toBe(7);
    const rcbOwner = friend2.room.participants.find(
      (p) => p.selectedFranchise === 'rcb'
    );
    expect(rcbOwner?.id).toBe(friend2.participantId);
    expect(rcbOwner?.isAi).toBe(false);

    // Human selects another franchise currently held by an AI bot (kkr) -> seamless swap!
    const claimedSnapshot = await selectFranchise(
      host.room.id,
      friend1.participantId,
      'kkr'
    );
    expect(claimedSnapshot.participants).toHaveLength(10);
    expect(
      claimedSnapshot.participants.find((p) => p.id === friend1.participantId)
        ?.selectedFranchise
    ).toBe('kkr');
    // Former human team (mi) is now held by the swapped AI bot (no duplicate franchises)
    const uniqueFranchises = new Set(
      claimedSnapshot.participants.map((p) => p.selectedFranchise)
    );
    expect(uniqueFranchises.size).toBe(10);
    expect(
      claimedSnapshot.participants.find((p) => p.selectedFranchise === 'mi')?.isAi
    ).toBe(true);

    // Humans acknowledge & ready up, then host updates purse/timer
    for (const p of [host, friend1, friend2]) {
      await acknowledgeRules(host.room.id, p.participantId, true);
      await toggleReady(host.room.id, p.participantId, true);
    }
    const updatedRoom = await updateRoomSettings(
      host.room.id,
      host.participantId,
      { purse: 120, timerSeconds: 15 }
    );

    const humansAfter = updatedRoom.participants.filter((p) => !p.isAi);
    const aisAfter = updatedRoom.participants.filter((p) => p.isAi);
    expect(humansAfter).toHaveLength(3);
    expect(aisAfter).toHaveLength(7);
    for (const h of humansAfter) {
      expect(h.isReady).toBe(false);
      expect(h.rulesAcknowledged).toBe(false);
    }
    for (const bot of aisAfter) {
      expect(bot.isReady).toBe(true);
      expect(bot.rulesAcknowledged).toBe(true);
      expect(bot.acknowledgedRulesVersion).toBe(updatedRoom.rulesVersion);
    }

    // Individual toggle off and back on via service
    const clearedOne = await configureMultiplayerAiFill(
      host.room.id,
      host.participantId,
      {
        mode: 'toggle_franchise',
        franchiseId: 'mi',
        enabled: false,
        difficulty: 'easy',
      }
    );
    expect(clearedOne.aiOpponentCount).toBe(6);
    expect(clearedOne.aiDifficulty).toBe('easy');
  });

  it('closes a waiting room cleanly when the last human leaves (never promotes AI to host)', async () => {
    const host = await createRoom({
      hostName: 'SoloLobbyHost',
      roomName: 'Temp Hybrid Room',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'srh',
    });

    const filled = await configureMultiplayerAiFill(
      host.room.id,
      host.participantId,
      { mode: 'fill_remaining', difficulty: 'medium' }
    );
    expect(filled.participants).toHaveLength(4);
    expect(filled.aiOpponentCount).toBe(3);

    const leaveRes = await leaveRoom(host.room.id, host.participantId);
    expect(leaveRes.roomClosed).toBe(true);
    expect(leaveRes.room).toBeNull();
    expect(leaveRes.newHostParticipantId).toBeNull();

    const remainingRooms = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, host.room.id));
    expect(remainingRooms).toHaveLength(0);
  });

  it('runs a hybrid multiplayer auction: initializes AI strategy, executes ai-tick atomically, accepts human counter-bid, and resolves SOLD', async () => {
    const host = await createRoom({
      hostName: 'LiveHybridHost',
      roomName: 'Hybrid Auction Live',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const friend = await joinRoom({
      code: host.room.code,
      displayName: 'LiveFriend',
      franchiseId: 'csk',
    });

    await configureMultiplayerAiFill(host.room.id, host.participantId, {
      mode: 'fill_remaining',
      difficulty: 'medium',
    });

    await acknowledgeRules(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, friend.participantId, true);
    await toggleReady(host.room.id, friend.participantId, true);

    await startAuction(host.room.id, host.participantId, {
      initialSetCode: 'A',
      requirePoolIntro: false,
    });

    // Verify AI strategy state & schedule persisted in DB
    const [sessionRow] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(sessionRow).toBeTruthy();
    expect(sessionRow.aiStrategyState).not.toBeNull();
    expect(sessionRow.aiDifficulty).toBe('medium');
    expect(sessionRow.nextAiActionAt).not.toBeNull();
    expect(sessionRow.aiPendingFranchiseId).not.toBeNull();

    const code = host.room.code;
    const params = { params: Promise.resolve({ code }) };
    const hostCookie = `${getRoomCookieName(code)}=${host.sessionToken}`;
    const friendCookie = `${getRoomCookieName(code)}=${friend.sessionToken}`;

    // Make AI turn immediately due
    const past = new Date(Date.now() - 2_000);
    await db
      .update(auctionSessions)
      .set({ nextAiActionAt: past })
      .where(eq(auctionSessions.id, sessionRow.id));

    // Stale expectedStateVersion is ignored atomically
    const staleRes = await aiTickRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/ai-tick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: hostCookie },
        body: JSON.stringify({ expectedStateVersion: sessionRow.stateVersion + 99 }),
      }),
      params
    );
    expect(staleRes.status).toBe(200);
    const staleJson = await staleRes.json();
    expect(staleJson.acted).toBe(false);
    expect(staleJson.reason).toBe('STALE_STATE');

    // Valid ai-tick executes an AI bid or pass
    const tickRes = await aiTickRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/ai-tick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: friendCookie },
        body: JSON.stringify({ expectedStateVersion: sessionRow.stateVersion }),
      }),
      params
    );
    expect(tickRes.status).toBe(200);
    const tickJson = await tickRes.json();
    expect(tickJson.ok).toBe(true);
    expect(tickJson.acted).toBe(true);
    expect(['AI_BID', 'AI_PASS', 'LOT_RESOLVED']).toContain(tickJson.reason);

    // Human counter-bids via REST /api/rooms/[code]/auction/bid
    const latestStateRes = await auctionReadRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction`, {
        method: 'GET',
        headers: { cookie: hostCookie },
      }),
      params
    );
    const latestStateJson = await latestStateRes.json();
    const currentBidVal: number | null = latestStateJson.session.currentBid ?? null;
    const basePriceVal: number = latestStateJson.session.currentPlayer.basePrice;
    const expectedBidAmount: number =
      currentBidVal === null
        ? basePriceVal
        : calculateNextValidBid(currentBidVal, basePriceVal);

    const bidRes = await bidRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: hostCookie },
        body: JSON.stringify({
          expectedAmount: expectedBidAmount,
          requestId: 'hybrid-human-bid-1',
        }),
      }),
      params
    );
    expect(bidRes.status).toBe(200);
    const bidJson = await bidRes.json();
    expect(bidJson.ok).toBe(true);
    expect(bidJson.auction.leadingFranchiseId).toBe('rcb');
    expect(bidJson.auction.currentBid).toBe(expectedBidAmount);

    // Expire lot timer and resolve cleanly to SOLD with purse deducted
    await db
      .update(auctionSessions)
      .set({
        timerExpiresAt: new Date(Date.now() - 1_000),
        nextAiActionAt: null,
      })
      .where(eq(auctionSessions.id, sessionRow.id));

    const resolveRes = await resolveRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/resolve`, {
        method: 'POST',
        headers: { cookie: hostCookie },
      }),
      params
    );
    expect(resolveRes.status).toBe(200);
    const resolveJson = await resolveRes.json();
    expect(resolveJson.auction.status).toBe('SOLD');

    const [rcbState] = await db
      .select()
      .from(auctionFranchiseStates)
      .where(eq(auctionFranchiseStates.auctionSessionId, sessionRow.id))
      .then((rows) => rows.filter((r) => r.franchiseId === 'rcb'));
    expect(rcbState.playersPurchased).toBe(1);
    expect(Number(rcbState.remainingPurse)).toBeLessThan(100);
  });
});
