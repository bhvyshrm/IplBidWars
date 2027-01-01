import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionSessions } from '@/db/schema';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import { POST as bidRoute } from '@/app/api/rooms/[code]/auction/bid/route';
import { POST as passRoute } from '@/app/api/rooms/[code]/auction/pass/route';
import { POST as nextRoute } from '@/app/api/rooms/[code]/auction/next/route';
import { POST as pauseRoute } from '@/app/api/rooms/[code]/auction/pause/route';
import { POST as reauctionRoute } from '@/app/api/rooms/[code]/auction/reauction/route';
import { POST as resolveRoute } from '@/app/api/rooms/[code]/auction/resolve/route';
import { GET as auctionStateRoute } from '@/app/api/rooms/[code]/auction/route';

describe('Phase 22 — Multiplayer Full REST / HTTP Live Sync Fallback (No Socket.IO)', () => {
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

  async function createStartedMultiplayerRoom() {
    const host = await createRoom({
      hostName: 'RestHost',
      roomName: 'Vercel HTTP Multiplayer',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'RestGuest',
      franchiseId: 'mi',
    });

    await acknowledgeRules(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    await startAuction(host.room.id, host.participantId, {
      initialSetCode: 'A',
      requirePoolIntro: false,
    });

    const hostCookie = `${getRoomCookieName(host.room.code)}=${host.sessionToken}`;
    const guestCookie = `${getRoomCookieName(host.room.code)}=${guest.sessionToken}`;

    return { host, guest, hostCookie, guestCookie };
  }

  it('runs a full 2-player multiplayer auction end-to-end purely over REST endpoints', async () => {
    const { host, hostCookie, guestCookie } = await createStartedMultiplayerRoom();
    const code = host.room.code;
    const params = { params: Promise.resolve({ code }) };

    // 1. Fetch initial authoritative auction state
    const initialRes = await auctionStateRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction`, {
        method: 'GET',
        headers: { cookie: hostCookie },
      }),
      params
    );
    expect(initialRes.status).toBe(200);
    const initialJson = await initialRes.json();
    expect(initialJson.initialized).toBe(true);
    const openingPrice: number = initialJson.session.currentPlayer.basePrice;
    const firstPlayerId: string = initialJson.session.currentPlayer.playerId;

    // 2. Host places opening bid via POST /auction/bid
    const bid1Res = await bidRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: hostCookie },
        body: JSON.stringify({ expectedAmount: openingPrice, requestId: 'req-1' }),
      }),
      params
    );
    expect(bid1Res.status).toBe(200);
    const bid1Json = await bid1Res.json();
    expect(bid1Json.ok).toBe(true);
    expect(bid1Json.auction.leadingFranchiseId).toBe('rcb');
    expect(bid1Json.auction.currentBid).toBe(openingPrice);

    // 3. Guest counter-bids via POST /auction/bid
    const counterPrice: number = bid1Json.auction.nextValidBid;
    const bid2Res = await bidRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: guestCookie },
        body: JSON.stringify({ expectedAmount: counterPrice, requestId: 'req-2' }),
      }),
      params
    );
    expect(bid2Res.status).toBe(200);
    const bid2Json = await bid2Res.json();
    expect(bid2Json.auction.leadingFranchiseId).toBe('mi');
    expect(bid2Json.auction.currentBid).toBe(counterPrice);

    // 4. Premature POST /auction/resolve is rejected with 409 TIMER_ACTIVE
    const prematureResolveRes = await resolveRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/resolve`, {
        method: 'POST',
        headers: { cookie: hostCookie },
      }),
      params
    );
    expect(prematureResolveRes.status).toBe(409);
    const prematureJson = await prematureResolveRes.json();
    expect(prematureJson.code).toBe('TIMER_ACTIVE');

    // 5. Non-host cannot pause; host can pause and resume
    const guestPauseRes = await pauseRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/pause`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: guestCookie },
        body: JSON.stringify({ paused: true }),
      }),
      params
    );
    expect(guestPauseRes.status).toBe(403);

    const hostPauseRes = await pauseRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/pause`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: hostCookie },
        body: JSON.stringify({ paused: true }),
      }),
      params
    );
    expect(hostPauseRes.status).toBe(200);
    expect((await hostPauseRes.json()).auction.status).toBe('PAUSED');

    const hostResumeRes = await pauseRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/pause`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: hostCookie },
        body: JSON.stringify({ paused: false }),
      }),
      params
    );
    expect(hostResumeRes.status).toBe(200);
    expect((await hostResumeRes.json()).auction.status).toBe('ACTIVE');

    // 6. Host passes -> since MI is the only remaining bidder, lot resolves immediately to SOLD
    const passRes = await passRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/pass`, {
        method: 'POST',
        headers: { cookie: hostCookie },
      }),
      params
    );
    expect(passRes.status).toBe(200);
    const passJson = await passRes.json();
    expect(passJson.auction.status).toBe('SOLD');
    expect(passJson.auction.leadingFranchiseId).toBe('mi');
    const miAfterSale = passJson.auction.franchises.find(
      (f: { id: string }) => f.id === 'mi'
    );
    expect(miAfterSale.slotsFilled).toBe(1);
    expect(miAfterSale.purse).toBeCloseTo(100 - counterPrice, 2);

    // 7. Non-host cannot advance; host advances to next player via POST /auction/next
    const guestNextRes = await nextRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/next`, {
        method: 'POST',
        headers: { cookie: guestCookie },
      }),
      params
    );
    expect(guestNextRes.status).toBe(403);

    const hostNextRes = await nextRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/next`, {
        method: 'POST',
        headers: { cookie: hostCookie },
      }),
      params
    );
    expect(hostNextRes.status).toBe(200);
    const nextJson = await hostNextRes.json();
    expect(nextJson.auction.status).toBe('ACTIVE');
    expect(nextJson.auction.currentPlayerId).not.toBe(firstPlayerId);

    // 8. Expire timer in DB and resolve via POST /auction/resolve -> UNSOLD
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: new Date(Date.now() - 2_000) })
      .where(eq(auctionSessions.roomId, host.room.id));

    const resolveRes = await resolveRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/resolve`, {
        method: 'POST',
        headers: { cookie: guestCookie },
      }),
      params
    );
    expect(resolveRes.status).toBe(200);
    const resolveJson = await resolveRes.json();
    expect(resolveJson.auction.status).toBe('UNSOLD');

    // 9. Host re-auctions the unsold player via POST /auction/reauction
    const reauctionRes = await reauctionRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${code}/auction/reauction`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: hostCookie },
        body: JSON.stringify({ requirePoolIntro: false }),
      }),
      params
    );
    expect(reauctionRes.status).toBe(200);
    const reauctionJson = await reauctionRes.json();
    expect(reauctionJson.auction.status).toBe('ACTIVE');
    expect(reauctionJson.auction.currentBid).toBeNull();
  });
});
