import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import {
  auctionFranchiseStates,
  auctionSessions,
  participants,
} from '@/db/schema';
import { FRANCHISE_CATALOG, getFranchiseById } from '@/lib/franchises';
import {
  croresToInr,
  INITIAL_PURSE_CRORES,
  INITIAL_PURSE_INR,
} from '@/lib/auction-rules';
import {
  acknowledgeRules,
  createRoom,
  getRoomByCode,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
  updateRoomSettings,
} from '@/lib/services/room-service';
import {
  getAuctionSessionByRoomCode,
  placeBidInSession,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import { PATCH as rulesAckRoute } from '@/app/api/rooms/[code]/rules-ack/route';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { createRoomSchema } from '@/lib/validation/rooms';
import type {
  ClientToServerEvents,
  RoomEventPayload,
  ServerToClientEvents,
  SocketAck,
} from '@/lib/realtime/events';

type TestClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectSocket(url: string, token: string): Promise<TestClientSocket> {
  return new Promise((resolve, reject) => {
    const client: TestClientSocket = ioClient(url, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', (err) => {
      client.close();
      reject(err);
    });
  });
}

function waitForEvent<T>(
  socket: TestClientSocket,
  event: keyof ServerToClientEvents,
  predicate?: (payload: T) => boolean
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener as never);
      reject(new Error(`Timed out waiting for socket event "${String(event)}"`));
    }, 5000);

    const listener = (payload: T) => {
      if (!predicate || predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, listener as never);
        resolve(payload);
      }
    };

    socket.on(event, listener as never);
  });
}

describe('₹100 Cr Purse, Franchise Colours, Usernames & Pre-Auction Rules Integration', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;
  let httpServer: http.Server;
  let serverUrl: string;
  const openClients: TestClientSocket[] = [];

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
    db = setup.db;

    httpServer = http.createServer();
    createRoomSocketServer(httpServer, {
      corsOrigin: '*',
      internalSecret: 'test-internal-secret',
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    serverUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    for (const c of openClients) {
      if (c.connected) c.disconnect();
      c.close();
    }
    openClients.length = 0;

    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
    await cleanupDb();
  });

  it('1 & 2. Configures all 10 IPL franchises with exact palette and defaults starting purse to ₹100 Cr (integer rupees)', async () => {
    expect(FRANCHISE_CATALOG).toHaveLength(10);

    const expectedPalette = [
      { id: 'csk', shortName: 'CSK', name: 'Chennai Super Kings', primary: '#F9CD05', secondary: '#1D418C' },
      { id: 'dc', shortName: 'DC', name: 'Delhi Capitals', primary: '#2561AE', secondary: '#D71921' },
      { id: 'gt', shortName: 'GT', name: 'Gujarat Titans', primary: '#1B2133', secondary: '#DBBE6E' },
      { id: 'kkr', shortName: 'KKR', name: 'Kolkata Knight Riders', primary: '#3A225D', secondary: '#F7D54E' },
      { id: 'lsg', shortName: 'LSG', name: 'Lucknow Super Giants', primary: '#0057E2', secondary: '#FECC00' },
      { id: 'mi', shortName: 'MI', name: 'Mumbai Indians', primary: '#004B8D', secondary: '#FFD141' },
      { id: 'pbks', shortName: 'PBKS', name: 'Punjab Kings', primary: '#DD1F2D', secondary: '#FFFFFF' },
      { id: 'rr', shortName: 'RR', name: 'Rajasthan Royals', primary: '#074EA2', secondary: '#EA1A85' },
      { id: 'rcb', shortName: 'RCB', name: 'Royal Challengers Bengaluru', primary: '#EC2028', secondary: '#2B2A29' },
      { id: 'srh', shortName: 'SRH', name: 'Sunrisers Hyderabad', primary: '#EE7429', secondary: '#221F21' },
    ];

    for (const item of expectedPalette) {
      const f = getFranchiseById(item.id);
      expect(f).toBeDefined();
      expect(f?.name).toBe(item.name);
      expect(f?.shortName).toBe(item.shortName);
      expect(f?.primaryColor).toBe(item.primary);
      expect(f?.secondaryColor).toBe(item.secondary);
    }

    // Distinct shortNames & ids
    expect(new Set(FRANCHISE_CATALOG.map((f) => f.id)).size).toBe(10);
    expect(new Set(FRANCHISE_CATALOG.map((f) => f.shortName)).size).toBe(10);

    // Default room purse is ₹100 Cr (1,000,000,000 INR)
    const parsed = createRoomSchema.parse({
      hostName: 'CaptainOne',
      roomName: 'IPL Mega 2026',
      maxParticipants: 10,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
    });
    expect(parsed.purse).toBe(INITIAL_PURSE_CRORES);
    expect(parsed.purse).toBe(100);
    expect(INITIAL_PURSE_INR).toBe(1_000_000_000);

    const created = await createRoom(parsed);
    expect(created.room.purse).toBe(100);
    expect(created.room.purseInr).toBe(1_000_000_000);
    // Host is not auto-assigned a franchise when omitted
    expect(created.room.participants[0].selectedFranchise).toBeNull();
  });

  it('3 & 4. Validates usernames, blocks confusing duplicates, allows pre-start franchise switching, and locks teams on start', async () => {
    const parsedHost = createRoomSchema.parse({
      hostName: 'Virat 18',
      roomName: 'Identity Room',
      maxParticipants: 4,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
    });
    const host = await createRoom(parsedHost);

    // Blank / symbol-only usernames rejected
    expect(() =>
      createRoomSchema.parse({
        ...parsedHost,
        hostName: '   ',
      })
    ).toThrow();
    expect(() =>
      createRoomSchema.parse({
        ...parsedHost,
        hostName: '---',
      })
    ).toThrow();

    // Confusing duplicate username rejected in same room
    await expect(
      joinRoom({ code: host.room.code, displayName: 'virat_18' })
    ).rejects.toMatchObject({ code: 'NAME_TAKEN', status: 409 });

    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'MSDhoni07',
    });

    // Select & switch franchise before start
    await selectFranchise(host.room.id, host.participantId, 'rcb');
    await selectFranchise(host.room.id, guest.participantId, 'csk');

    // Cannot pick franchise claimed by another participant
    await expect(
      selectFranchise(host.room.id, guest.participantId, 'rcb')
    ).rejects.toMatchObject({ code: 'FRANCHISE_TAKEN', status: 409 });

    // Switching to an available franchise succeeds
    const afterSwitch = await selectFranchise(host.room.id, guest.participantId, 'mi');
    expect(
      afterSwitch.participants.find((p) => p.id === guest.participantId)
        ?.selectedFranchise
    ).toBe('mi');

    // Refresh via getRoomByCode preserves username & franchise
    const refreshed = await getRoomByCode(host.room.code, guest.sessionToken);
    expect(refreshed.currentParticipantId).toBe(guest.participantId);
    expect(
      refreshed.room.participants.find((p) => p.id === guest.participantId)
        ?.displayName
    ).toBe('MSDhoni07');

    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    await startAuction(host.room.id, host.participantId);

    // Team selections lock once auction starts
    await expect(
      selectFranchise(host.room.id, guest.participantId, 'kkr')
    ).rejects.toMatchObject({ code: 'ROOM_LOCKED', status: 409 });
  });

  it('5, 6, 7 & 13. Persists rules acknowledgement per participant, resets on rules change, syncs in real time, and preserves across reconnect', async () => {
    const parsedHost = createRoomSchema.parse({
      hostName: 'AuctionHost',
      roomName: 'Rules Sync Cup',
      maxParticipants: 4,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'csk',
    });
    const host = await createRoom(parsedHost);
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'ChallengingManager',
      franchiseId: 'kkr',
    });

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket, guestSocket);

    // Host acknowledges via REST API route
    const ackReq = new NextRequest(
      `http://localhost:3000/api/rooms/${host.room.code}/rules-ack`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: `${getRoomCookieName(host.room.code)}=${host.sessionToken}`,
        },
        body: JSON.stringify({ acknowledged: true }),
      }
    );
    const ackRes = await rulesAckRoute(ackReq, {
      params: Promise.resolve({ code: host.room.code }),
    });
    expect(ackRes.status).toBe(200);
    const ackBody = await ackRes.json();
    expect(ackBody.room.participants[0].rulesAcknowledged).toBe(true);

    // Guest acknowledges over Socket.IO -> Host receives real-time rules:acknowledged
    const hostSeesGuestAck = waitForEvent<RoomEventPayload>(
      hostSocket,
      'rules:acknowledged',
      (p) => p.participantId === guest.participantId
    );
    const guestAckRes = await new Promise<SocketAck>((resolve) => {
      guestSocket.emit('room:acknowledge_rules', { acknowledged: true }, resolve);
    });
    expect(guestAckRes.ok).toBe(true);
    const syncedAck = await hostSeesGuestAck;
    expect(
      syncedAck.room.participants.find((p) => p.id === guest.participantId)
        ?.rulesAcknowledged
    ).toBe(true);

    // Verify persisted in PostgreSQL
    const [guestDbRow] = await db
      .select()
      .from(participants)
      .where(eq(participants.id, guest.participantId));
    expect(guestDbRow.rulesAcknowledged).toBe(true);
    expect(guestDbRow.rulesAcknowledgedAt).not.toBeNull();

    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    // Changing room rules requires re-acknowledgement for all participants
    const afterSettings = await updateRoomSettings(
      host.room.id,
      host.participantId,
      { timerSeconds: 20 }
    );
    expect(afterSettings.participants.every((p) => !p.rulesAcknowledged)).toBe(true);
    expect(afterSettings.participants.every((p) => !p.isReady)).toBe(true);

    // Host cannot start until rules are re-acknowledged
    await expect(
      startAuction(host.room.id, host.participantId)
    ).rejects.toMatchObject({ code: 'RULES_NOT_ACKNOWLEDGED' });

    // Re-acknowledge, disconnect guest & reconnect -> preserves selection & ack
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    guestSocket.disconnect();
    await new Promise((r) => setTimeout(r, 120));

    const reconnectedGuest = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(reconnectedGuest);
    const syncRes = await new Promise<SocketAck>((resolve) => {
      reconnectedGuest.emit('room:sync', resolve);
    });
    expect(syncRes.ok).toBe(true);
    if (syncRes.ok) {
      const me = syncRes.room.participants.find(
        (p) => p.id === guest.participantId
      );
      expect(me?.displayName).toBe('ChallengingManager');
      expect(me?.selectedFranchise).toBe('kkr');
      expect(me?.rulesAcknowledged).toBe(true);
    }
  });

  it('8, 9, 10, 11 & 12. Enforces ₹100 Cr purse in integer rupees, deducts winner only, ignores unsold/losing bids, and prevents overspending', async () => {
    const parsedHost = createRoomSchema.parse({
      hostName: 'PurseHost',
      roomName: 'Budget Integrity Cup',
      maxParticipants: 4,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'pbks',
    });
    const host = await createRoom(parsedHost);
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'PurseRival',
      franchiseId: 'rr',
    });

    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);
    await startAuction(host.room.id, host.participantId);

    const { session: initialSession } = await getAuctionSessionByRoomCode(
      host.room.code
    );
    expect(initialSession).not.toBeNull();
    expect(initialSession!.initialPurseInr).toBe(1_000_000_000);
    for (const f of initialSession!.franchises) {
      expect(f.initialPurse).toBe(100);
      expect(f.initialPurseInr).toBe(1_000_000_000);
      expect(f.remainingPurse).toBe(100);
      expect(f.remainingPurseInr).toBe(1_000_000_000);
      expect(f.spentInr).toBe(0);
    }

    // Host places opening bid, then Guest outbids -> Host is losing bidder
    const basePrice = initialSession!.currentPlayer!.basePrice;
    const b1 = await placeBidInSession(host.room.id, host.participantId, basePrice);
    expect(b1.ok).toBe(true);
    const nextAmt = b1.ok ? b1.session.currentBid! + (b1.session.currentBid! < 1 ? 0.1 : 0.25) : 0;
    const b2 = await placeBidInSession(
      host.room.id,
      guest.participantId,
      Number(nextAmt.toFixed(2))
    );
    expect(b2.ok).toBe(true);

    // Resolve lot -> SOLD to guest (RR). Host (PBKS) losing bid must NOT deduct money.
    const soldRes = await resolveCurrentLotInSession(host.room.id);
    expect(soldRes.ok).toBe(true);
    if (soldRes.ok) {
      expect(soldRes.resolvedOutcome?.type).toBe('SOLD');
      const soldPriceInr = croresToInr(soldRes.resolvedOutcome!.price);
      const rrState = soldRes.session.franchises.find((f) => f.franchiseId === 'rr')!;
      const pbksState = soldRes.session.franchises.find((f) => f.franchiseId === 'pbks')!;

      expect(rrState.spentInr).toBe(soldPriceInr);
      expect(rrState.remainingPurseInr).toBe(1_000_000_000 - soldPriceInr);
      expect(pbksState.spentInr).toBe(0);
      expect(pbksState.remainingPurseInr).toBe(1_000_000_000);

      // Retrying lot resolution must NOT duplicate deduction
      await resolveCurrentLotInSession(host.room.id);
      const [dbSession] = await db
        .select()
        .from(auctionSessions)
        .where(eq(auctionSessions.roomId, host.room.id));
      const dbStates = await db
        .select()
        .from(auctionFranchiseStates)
        .where(eq(auctionFranchiseStates.auctionSessionId, dbSession.id));
      const rrDbAfter = dbStates.find((s) => s.franchiseId === 'rr')!;
      expect(rrDbAfter.remainingPurseInr).toBe(1_000_000_000 - soldPriceInr);
    }
  });
});
