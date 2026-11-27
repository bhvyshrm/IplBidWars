import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import {
  createRoom,
  joinRoom,
  selectFranchise,
  toggleReady,
} from '@/lib/services/room-service';
import type {
  AuctionSocketAck,
  ClientToServerEvents,
  ServerToClientEvents,
  SocketAck,
} from '@/lib/realtime/events';
import type { AuctionStateSnapshot } from '@/lib/realtime/auction-types';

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

describe('Authoritative Live Auction Socket Integration', () => {
  let cleanupDb: () => Promise<void>;
  let httpServer: http.Server;
  let serverUrl: string;
  const openClients: TestClientSocket[] = [];

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;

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

  async function setupStartedRoom() {
    const host = await createRoom({
      hostName: 'HostCaptain',
      roomName: 'Authoritative Arena',
      maxParticipants: 4,
      purse: 50,
      minSquad: 11,
      maxSquad: 20,
      timerSeconds: 20,
      bidIncrement: 1.0,
      franchiseId: 'blr-titans',
    });

    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'GuestBidder',
    });
    await selectFranchise(host.room.id, guest.participantId, 'mum-strikers');
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket, guestSocket);

    const guestAuctionInit = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state'
    );

    const startAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', resolve);
    });
    expect(startAck.ok).toBe(true);

    const { auction } = await guestAuctionInit;
    return { host, guest, hostSocket, guestSocket, initialAuction: auction };
  }

  it('initializes clean auction state without fake bids and enforces server-side bid validation', async () => {
    const { hostSocket, guestSocket, initialAuction } = await setupStartedRoom();

    expect(initialAuction.status).toBe('ACTIVE');
    expect(initialAuction.currentBid).toBeNull();
    expect(initialAuction.leadingFranchiseId).toBeNull();
    expect(initialAuction.franchises).toHaveLength(2);
    expect(initialAuction.nextValidBid).toBe(2.0);

    // Host opens bidding at base price
    const guestSeesOpen = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.currentBid === 2.0
    );

    const openAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', { expectedAmount: 2.0 }, resolve);
    });
    expect(openAck.ok).toBe(true);
    const afterOpen = await guestSeesOpen;
    expect(afterOpen.auction.leadingFranchiseId).toBe('blr-titans');
    expect(afterOpen.auction.nextValidBid).toBe(3.0);

    // Leading franchise cannot bid again consecutively
    const doubleBidAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', { expectedAmount: 3.0 }, resolve);
    });
    expect(doubleBidAck.ok).toBe(false);
    if (!doubleBidAck.ok) {
      expect(doubleBidAck.code).toBe('ALREADY_LEADING');
    }

    // Stale expectedAmount is rejected
    const staleAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:place_bid', { expectedAmount: 2.0 }, resolve);
    });
    expect(staleAck.ok).toBe(false);
    if (!staleAck.ok) {
      expect(staleAck.code).toBe('STALE_BID');
    }
  });

  it('resolves lot as SOLD when rival passes, deducts purse, and enforces host-only lot advance', async () => {
    const { hostSocket, guestSocket } = await setupStartedRoom();

    // Guest places opening bid
    const hostSeesBid = waitForEvent<{ auction: AuctionStateSnapshot }>(
      hostSocket,
      'auction:state',
      (p) => p.auction.leadingFranchiseId === 'mum-strikers'
    );
    const bidAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:place_bid', { expectedAmount: 2.0 }, resolve);
    });
    expect(bidAck.ok).toBe(true);
    await hostSeesBid;

    // Leading franchise cannot pass
    const badPassAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:pass', resolve);
    });
    expect(badPassAck.ok).toBe(false);

    // Host (non-leading) passes -> since only 2 franchises, player immediately sells to mum-strikers
    const soldPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.status === 'SOLD'
    );
    const passAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:pass', resolve);
    });
    expect(passAck.ok).toBe(true);

    const { auction: soldAuction } = await soldPromise;
    expect(soldAuction.status).toBe('SOLD');
    const mum = soldAuction.franchises.find((f) => f.id === 'mum-strikers')!;
    expect(mum.purse).toBe(48);
    expect(mum.slotsFilled).toBe(1);
    expect(mum.purchasedPlayers).toHaveLength(1);

    // Non-host cannot advance to next player
    const guestNextAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:next_player', resolve);
    });
    expect(guestNextAck.ok).toBe(false);
    if (!guestNextAck.ok) {
      expect(guestNextAck.code).toBe('FORBIDDEN');
    }

    // Host advances to next player
    const nextLotPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.currentPlayerIndex === 1 && p.auction.status === 'ACTIVE'
    );
    const hostNextAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:next_player', resolve);
    });
    expect(hostNextAck.ok).toBe(true);
    const { auction: nextAuction } = await nextLotPromise;
    expect(nextAuction.currentBid).toBeNull();
    expect(nextAuction.leadingFranchiseId).toBeNull();
  });
});
