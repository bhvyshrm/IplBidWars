import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import {
  auctionBids,
  auctionFranchiseStates,
  auctionSessions,
  participants,
} from '@/db/schema';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import {
  acknowledgeRules,
  authenticateRoomParticipant,
  createRoom,
  getRoomByCode,
  joinRoom,
  leaveRoom,
  removeParticipant,
  selectFranchise,
  setParticipantPresence,
  startAuction,
  toggleReady,
  updateRoomSettings,
  verifyParticipantMembershipById,
} from '@/lib/services/room-service';
import {
  passLotInSession,
  placeBidInSession,
} from '@/lib/services/auction-service';
import { POST as leaveRoute } from '@/app/api/rooms/[code]/leave/route';
import { GET as socketTokenRoute } from '@/app/api/rooms/[code]/socket-token/route';
import { POST as joinRoute } from '@/app/api/rooms/join/route';
import { PATCH as franchiseRoute } from '@/app/api/rooms/[code]/franchise/route';
import type {
  AuctionSocketAck,
  ClientToServerEvents,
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

describe('Phase 13 (IBW-003) — Soft-Left Participant Authorization & Token Revocation', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;
  let httpServer: http.Server;
  let serverUrl: string;
  let prevInternalUrl: string | undefined;
  let prevInternalSecret: string | undefined;
  const internalSecret = 'phase13-soft-leave-secret';
  const openClients: TestClientSocket[] = [];

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
    db = setup.db;

    httpServer = http.createServer();
    createRoomSocketServer(httpServer, {
      corsOrigin: '*',
      internalSecret,
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    serverUrl = `http://127.0.0.1:${addr.port}`;

    prevInternalUrl = process.env.SOCKET_SERVER_INTERNAL_URL;
    prevInternalSecret = process.env.INTERNAL_API_SECRET;
    process.env.SOCKET_SERVER_INTERNAL_URL = serverUrl;
    process.env.INTERNAL_API_SECRET = internalSecret;
  });

  afterEach(async () => {
    for (const c of openClients.splice(0)) {
      c.disconnect();
    }
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    if (prevInternalUrl === undefined) {
      delete process.env.SOCKET_SERVER_INTERNAL_URL;
    } else {
      process.env.SOCKET_SERVER_INTERNAL_URL = prevInternalUrl;
    }
    if (prevInternalSecret === undefined) {
      delete process.env.INTERNAL_API_SECRET;
    } else {
      process.env.INTERNAL_API_SECRET = prevInternalSecret;
    }
    await cleanupDb();
  });

  async function setupThreePlayerActiveAuction() {
    const host = await createRoom({
      hostName: 'HostOne',
      roomName: 'Soft Leave Audit',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const guest1 = await joinRoom({
      code: host.room.code,
      displayName: 'GuestOne',
      franchiseId: 'mi',
    });
    const guest2 = await joinRoom({
      code: host.room.code,
      displayName: 'GuestTwo',
      franchiseId: 'csk',
    });

    for (const p of [host, guest1, guest2]) {
      await acknowledgeRules(host.room.id, p.participantId, true);
      await toggleReady(host.room.id, p.participantId, true);
    }

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guest1Socket = await connectSocket(serverUrl, guest1.socketToken);
    const guest2Socket = await connectSocket(serverUrl, guest2.socketToken);
    openClients.push(hostSocket, guest1Socket, guest2Socket);

    const startAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', { setCode: 'A' }, resolve);
    });
    expect(startAck.ok).toBe(true);

    return { host, guest1, guest2, hostSocket, guest1Socket, guest2Socket };
  }

  it('synchronizes left status across participants & franchise states, rotates token, disconnects live socket, and preserves bid history', async () => {
    const { host, guest1, guest1Socket } = await setupThreePlayerActiveAuction();

    // Guest1 places opening bid before leaving so we verify bid history preservation
    const bidAck = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:place_bid', {}, resolve);
    });
    expect(bidAck.ok).toBe(true);

    const [beforeRow] = await db
      .select()
      .from(participants)
      .where(eq(participants.id, guest1.participantId));
    const oldTokenHash = beforeRow.sessionTokenHash;

    const disconnectPromise = new Promise<void>((resolve) => {
      if (!guest1Socket.connected) {
        resolve();
        return;
      }
      guest1Socket.once('disconnect', () => resolve());
    });

    const guest1Cookie = `${getRoomCookieName(host.room.code)}=${guest1.sessionToken}`;
    const leaveRes = await leaveRoute(
      new NextRequest(
        `http://localhost:3000/api/rooms/${host.room.code}/leave`,
        {
          method: 'POST',
          headers: { cookie: guest1Cookie },
        }
      ),
      { params: Promise.resolve({ code: host.room.code }) }
    );
    expect(leaveRes.status).toBe(200);

    // Live socket belonging to departing participant is disconnected by /internal/emit
    await disconnectPromise;
    expect(guest1Socket.connected).toBe(false);

    // Verify participants & auction_franchise_states are synchronized to 'left' and token hash rotated
    const [afterParticipant] = await db
      .select()
      .from(participants)
      .where(eq(participants.id, guest1.participantId));
    expect(afterParticipant.participantStatus).toBe('left');
    expect(afterParticipant.isOnline).toBe(false);
    expect(afterParticipant.isHost).toBe(false);
    expect(afterParticipant.sessionTokenHash).not.toBe(oldTokenHash);

    const [sessionRow] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    const [afterFranchise] = await db
      .select()
      .from(auctionFranchiseStates)
      .where(
        and(
          eq(auctionFranchiseStates.auctionSessionId, sessionRow.id),
          eq(auctionFranchiseStates.participantId, guest1.participantId)
        )
      );
    expect(afterFranchise.participantStatus).toBe('left');

    // Bid history remains preserved intact
    const bids = await db
      .select()
      .from(auctionBids)
      .where(eq(auctionBids.auctionSessionId, sessionRow.id));
    expect(bids).toHaveLength(1);
    expect(bids[0].participantId).toBe(guest1.participantId);
  });

  it('rejects old room cookie, old socket token, bid/pass attempts, and presence resurrection after leaving', async () => {
    const { host, guest1, guest2 } = await setupThreePlayerActiveAuction();
    const oldCookie = `${getRoomCookieName(host.room.code)}=${guest1.sessionToken}`;

    await leaveRoom(host.room.id, guest1.participantId);

    // Old room cookie fails socket-token, leave, franchise, and join endpoints
    const tokenRes = await socketTokenRoute(
      new NextRequest(
        `http://localhost:3000/api/rooms/${host.room.code}/socket-token`,
        { headers: { cookie: oldCookie } }
      ),
      { params: Promise.resolve({ code: host.room.code }) }
    );
    expect(tokenRes.status).toBe(401);

    const leaveAgainRes = await leaveRoute(
      new NextRequest(
        `http://localhost:3000/api/rooms/${host.room.code}/leave`,
        { method: 'POST', headers: { cookie: oldCookie } }
      ),
      { params: Promise.resolve({ code: host.room.code }) }
    );
    expect(leaveAgainRes.status).toBe(401);

    const franchiseRes = await franchiseRoute(
      new NextRequest(
        `http://localhost:3000/api/rooms/${host.room.code}/franchise`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            cookie: oldCookie,
          },
          body: JSON.stringify({ franchiseId: 'srh' }),
        }
      ),
      { params: Promise.resolve({ code: host.room.code }) }
    );
    expect(franchiseRes.status).toBe(401);

    const rejoinRes = await joinRoute(
      new NextRequest('http://localhost:3000/api/rooms/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: oldCookie,
        },
        body: JSON.stringify({
          code: host.room.code,
          displayName: 'GuestOne',
        }),
      })
    );
    expect(rejoinRes.status).toBe(409);

    // getRoomByCode does not authenticate old cookie
    const lookup = await getRoomByCode(host.room.code, guest1.sessionToken);
    expect(lookup.currentParticipantId).toBeNull();

    // Old socket token rejected during Socket.IO authentication
    await expect(connectSocket(serverUrl, guest1.socketToken)).rejects.toThrow(
      /FORBIDDEN/
    );

    // Presence update cannot flip a left participant back online
    const presenceRes = await setParticipantPresence(
      host.room.id,
      guest1.participantId,
      true
    );
    expect(presenceRes).toBeNull();

    // Direct bid & pass calls rejected for left participant
    const bidAfterLeave = await placeBidInSession(
      host.room.id,
      guest1.participantId
    );
    expect(bidAfterLeave.ok).toBe(false);
    if (!bidAfterLeave.ok) {
      expect(bidAfterLeave.code).toBe('PARTICIPANT_LEFT');
    }

    const passAfterLeave = await passLotInSession(
      host.room.id,
      guest1.participantId
    );
    expect(passAfterLeave.ok).toBe(false);
    if (!passAfterLeave.ok) {
      expect(passAfterLeave.code).toBe('PARTICIPANT_LEFT');
    }

    // Even if a legacy left row still had an unrotated token, auth helpers reject it with 403 FORBIDDEN
    const [guest2Row] = await db
      .select()
      .from(participants)
      .where(eq(participants.id, guest2.participantId));
    await db
      .update(participants)
      .set({ participantStatus: 'left', isOnline: false })
      .where(eq(participants.id, guest2.participantId));
    expect(guest2Row.sessionTokenHash).toBeTruthy();

    await expect(
      authenticateRoomParticipant(host.room.code, guest2.sessionToken)
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

    await expect(
      verifyParticipantMembershipById(host.room.id, guest2.participantId)
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

    await expect(
      joinRoom(
        { code: host.room.code, displayName: 'GuestTwo' },
        guest2.sessionToken
      )
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });

  it('prevents left participant from performing host or lobby actions in waiting state', async () => {
    const host = await createRoom({
      hostName: 'LobbyHost',
      roomName: 'Left Lobby Guards',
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
      displayName: 'LobbyGuest',
      franchiseId: 'mi',
    });

    // Simulate a left status row in waiting state (e.g. legacy/edge state)
    await db
      .update(participants)
      .set({ participantStatus: 'left' })
      .where(eq(participants.id, host.participantId));

    await expect(
      selectFranchise(host.room.id, host.participantId, 'kkr')
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    await expect(
      acknowledgeRules(host.room.id, host.participantId, true)
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    await expect(
      toggleReady(host.room.id, host.participantId, true)
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    await expect(
      updateRoomSettings(host.room.id, host.participantId, { name: 'Hacked' })
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    await expect(
      removeParticipant(host.room.id, host.participantId, guest.participantId)
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    await expect(
      startAuction(host.room.id, host.participantId)
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });

  it('excludes left participants from eligible-rival pass calculation so active players can resolve the lot', async () => {
    const { host, guest1, guest2, hostSocket, guest2Socket } =
      await setupThreePlayerActiveAuction();

    // Guest1 leaves without passing on the current lot
    await leaveRoom(host.room.id, guest1.participantId);

    // Host bids, Guest2 (only remaining active rival) passes -> lot must resolve SOLD immediately
    const bidAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', {}, resolve);
    });
    expect(bidAck.ok).toBe(true);

    const passAck = await new Promise<AuctionSocketAck>((resolve) => {
      guest2Socket.emit('auction:pass', resolve);
    });
    expect(passAck.ok).toBe(true);
    if (passAck.ok) {
      expect(passAck.auction.status).toBe('SOLD');
      expect(passAck.auction.leadingFranchiseId).toBe('rcb');
    }
  });

  it('preserves legitimate disconnect/reconnect rejoin when participant did not leave', async () => {
    const { guest1, guest1Socket, host } =
      await setupThreePlayerActiveAuction();

    // Simulate temporary disconnect without calling leaveRoom
    guest1Socket.disconnect();
    await new Promise((r) => setTimeout(r, 80));

    // Rejoining with existing active session cookie succeeds and issues fresh socket token
    const rejoined = await joinRoom(
      { code: host.room.code, displayName: 'GuestOne' },
      guest1.sessionToken
    );
    expect(rejoined.rejoined).toBe(true);
    expect(rejoined.participantId).toBe(guest1.participantId);

    const reconnectedSocket = await connectSocket(serverUrl, rejoined.socketToken);
    openClients.push(reconnectedSocket);

    const bidAck = await new Promise<AuctionSocketAck>((resolve) => {
      reconnectedSocket.emit('auction:place_bid', {}, resolve);
    });
    expect(bidAck.ok).toBe(true);
  });
});
