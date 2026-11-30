import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import { createRoom, joinRoom } from '@/lib/services/room-service';
import type {
  ClientToServerEvents,
  RoomEventPayload,
  ServerToClientEvents,
  SocketAck,
} from '@/lib/realtime/events';

type TestClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectSocket(
  url: string,
  token: string
): Promise<TestClientSocket> {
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

describe('Real-Time Socket.IO Multiplayer Lobby Integration', () => {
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

  it('synchronizes joins, franchise selection, ready status, and auction start across two devices', async () => {
    const host = await createRoom({
      hostName: 'HostDevice',
      roomName: 'Live Sync Battle',
      maxParticipants: 6,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.5,
      franchiseId: 'blr-titans',
    });

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    openClients.push(hostSocket);

    // Player 2 joins via service, then connects socket
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'GuestDevice',
    });

    // Notify via internal emit as Next.js join route does
    const joinedPromise = waitForEvent<RoomEventPayload>(
      hostSocket,
      'participant:joined'
    );
    await fetch(`${serverUrl}/internal/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': 'test-internal-secret',
      },
      body: JSON.stringify({
        roomId: host.room.id,
        event: 'participant:joined',
        payload: { participantId: guest.participantId, room: guest.room },
      }),
    });
    const joinedEvent = await joinedPromise;
    expect(joinedEvent.room.participants).toHaveLength(2);

    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(guestSocket);

    // 4. Franchise selection synchronizes across devices
    const franchiseSyncPromise = waitForEvent<RoomEventPayload>(
      hostSocket,
      'franchise:updated',
      (p) => p.participantId === guest.participantId
    );
    const selectAck = await new Promise<SocketAck>((resolve) => {
      guestSocket.emit(
        'room:select_franchise',
        { franchiseId: 'mum-strikers' },
        resolve
      );
    });
    expect(selectAck.ok).toBe(true);

    const franchiseSynced = await franchiseSyncPromise;
    expect(
      franchiseSynced.room.participants.find(
        (p) => p.id === guest.participantId
      )?.selectedFranchise
    ).toBe('mi');

    // 5. Duplicate franchise selection rejected over Socket.IO
    const dupAck = await new Promise<SocketAck>((resolve) => {
      guestSocket.emit(
        'room:select_franchise',
        { franchiseId: 'blr-titans' },
        resolve
      );
    });
    expect(dupAck.ok).toBe(false);
    if (!dupAck.ok) {
      expect(dupAck.code).toBe('FRANCHISE_TAKEN');
    }

    // 6. Rules acknowledgement + Ready status synchronizes
    await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:acknowledge_rules', { acknowledged: true }, resolve);
    });
    const hostReadySync = waitForEvent<RoomEventPayload>(
      guestSocket,
      'ready:updated',
      (p) => p.participantId === host.participantId
    );
    await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:toggle_ready', { isReady: true }, resolve);
    });
    const readyPayload = await hostReadySync;
    expect(
      readyPayload.room.participants.find((p) => p.id === host.participantId)
        ?.isReady
    ).toBe(true);

    // 7. Non-host cannot start auction over Socket.IO
    const nonHostStartAck = await new Promise<SocketAck>((resolve) => {
      guestSocket.emit('room:start_auction', resolve);
    });
    expect(nonHostStartAck.ok).toBe(false);
    if (!nonHostStartAck.ok) {
      expect(nonHostStartAck.code).toBe('FORBIDDEN');
    }

    // 9. Host cannot start while guest has not acknowledged rules or readied up
    const prematureStartAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', resolve);
    });
    expect(prematureStartAck.ok).toBe(false);
    if (!prematureStartAck.ok) {
      expect(prematureStartAck.code).toBe('RULES_NOT_ACKNOWLEDGED');
    }

    // Guest acknowledges rules & readies up -> Host starts -> Both receive room:starting
    await new Promise<SocketAck>((resolve) => {
      guestSocket.emit('room:acknowledge_rules', { acknowledged: true }, resolve);
    });
    await new Promise<SocketAck>((resolve) => {
      guestSocket.emit('room:toggle_ready', { isReady: true }, resolve);
    });

    const guestStartingPromise = waitForEvent<RoomEventPayload>(
      guestSocket,
      'room:starting'
    );
    const hostStartAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', resolve);
    });
    expect(hostStartAck.ok).toBe(true);

    const startingPayload = await guestStartingPromise;
    expect(startingPayload.room.status).toBe('starting');
    expect(startingPayload.redirectUrl).toBe(`/auction/${host.room.code}`);
  });

  it('11. Handles unexpected disconnects and clean reconnection (preserving host privileges)', async () => {
    const host = await createRoom({
      hostName: 'HostDrop',
      roomName: 'Reconnect Cup',
      maxParticipants: 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.5,
      franchiseId: 'che-royals',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'SteadyGuest',
    });

    const hostSocket1 = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket1, guestSocket);

    // Host unexpectedly disconnects
    const offlineEventPromise = waitForEvent<RoomEventPayload>(
      guestSocket,
      'participant:presence',
      (p) => p.participantId === host.participantId && p.isOnline === false
    );
    hostSocket1.disconnect();
    const offlineEvent = await offlineEventPromise;
    const offlineHost = offlineEvent.room.participants.find(
      (p) => p.id === host.participantId
    );
    expect(offlineHost?.isOnline).toBe(false);
    expect(offlineHost?.isHost).toBe(true);

    // Host reconnects with fresh socket
    const onlineEventPromise = waitForEvent<RoomEventPayload>(
      guestSocket,
      'participant:presence',
      (p) => p.participantId === host.participantId && p.isOnline === true
    );
    const hostSocket2 = await connectSocket(serverUrl, host.socketToken);
    openClients.push(hostSocket2);
    const onlineEvent = await onlineEventPromise;
    const reconnectedHost = onlineEvent.room.participants.find(
      (p) => p.id === host.participantId
    );
    expect(reconnectedHost?.isOnline).toBe(true);
    expect(reconnectedHost?.isHost).toBe(true);
  });

  it('12. Isolates socket rooms so users in Room A never receive Room B events & rejects forged tokens', async () => {
    const roomA = await createRoom({
      hostName: 'AlphaHost',
      roomName: 'Room Alpha',
      maxParticipants: 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.5,
      franchiseId: 'blr-titans',
    });
    const roomB = await createRoom({
      hostName: 'BetaHost',
      roomName: 'Room Beta',
      maxParticipants: 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.5,
      franchiseId: 'kol-knights',
    });

    const socketA = await connectSocket(serverUrl, roomA.socketToken);
    const socketB = await connectSocket(serverUrl, roomB.socketToken);
    openClients.push(socketA, socketB);

    let roomAReceivedBetaEvent = false;
    socketA.on('franchise:updated', () => {
      roomAReceivedBetaEvent = true;
    });
    socketA.on('ready:updated', () => {
      roomAReceivedBetaEvent = true;
    });

    await new Promise<SocketAck>((resolve) => {
      socketB.emit('room:select_franchise', { franchiseId: 'hyd-hawks' }, resolve);
    });
    await new Promise<SocketAck>((resolve) => {
      socketB.emit('room:acknowledge_rules', { acknowledged: true }, resolve);
    });
    await new Promise<SocketAck>((resolve) => {
      socketB.emit('room:toggle_ready', { isReady: true }, resolve);
    });

    await new Promise((r) => setTimeout(r, 150));
    expect(roomAReceivedBetaEvent).toBe(false);

    // Invalid socket token is rejected on handshake
    await expect(
      connectSocket(serverUrl, 'forged.invalid.token')
    ).rejects.toThrow();
  });
});
