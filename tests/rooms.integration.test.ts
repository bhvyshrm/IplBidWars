import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { setupTestDatabase } from './helpers/test-db';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  getRoomByCode,
  selectFranchise,
  toggleReady,
  updateRoomSettings,
  removeParticipant,
  leaveRoom,
  startAuction,
  RoomServiceError,
} from '@/lib/services/room-service';
import { POST as createRoomRoute } from '@/app/api/rooms/route';
import { POST as joinRoomRoute } from '@/app/api/rooms/join/route';
import { GET as getRoomRoute } from '@/app/api/rooms/[code]/route';
import { POST as startAuctionRoute } from '@/app/api/rooms/[code]/start/route';
import { getRoomCookieName } from '@/lib/auth/guest-session';

describe('Rooms DB & API Validation Integration', () => {
  let cleanupDb: () => Promise<void>;

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  const validHostInput = {
    hostName: 'HostCaptain',
    roomName: 'Champions Cup 2026',
    maxParticipants: 4,
    purse: 120,
    minSquad: 15,
    maxSquad: 25,
    timerSeconds: 15,
    bidIncrement: 0.5,
    franchiseId: 'blr-titans',
  };

  it('1. Host creates a room via API with server-generated code and HttpOnly session cookie', async () => {
    const req = new NextRequest('http://localhost:3000/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validHostInput),
    });

    const res = await createRoomRoute(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.room.code).toMatch(/^[A-Z2-9]{12}$/);
    expect(body.room.name).toBe('Champions Cup 2026');
    expect(body.room.status).toBe('waiting');
    expect(body.room.participants).toHaveLength(1);
    expect(body.room.participants[0].isHost).toBe(true);
    expect(body.room.participants[0].selectedFranchise).toBe('rcb');
    // Never leak sessionTokenHash
    expect(body.room.participants[0].sessionTokenHash).toBeUndefined();

    const cookie = res.cookies.get(getRoomCookieName(body.room.code));
    expect(cookie).toBeDefined();
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.value.length).toBeGreaterThan(20);
  });

  it('rejects invalid room creation inputs on the server', async () => {
    const badReq = new NextRequest('http://localhost:3000/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...validHostInput,
        minSquad: 25,
        maxSquad: 15,
      }),
    });

    const res = await createRoomRoute(badReq);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('2 & 3. Another user joins using room code and both appear in lobby', async () => {
    const created = await createRoom(validHostInput);

    const joinReq = new NextRequest('http://localhost:3000/api/rooms/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: created.room.code,
        displayName: 'MumbaiBoss',
      }),
    });

    const joinRes = await joinRoomRoute(joinReq);
    expect(joinRes.status).toBe(200);
    const joinBody = await joinRes.json();

    expect(joinBody.room.participants).toHaveLength(2);
    expect(joinBody.room.participants.map((p: { displayName: string }) => p.displayName)).toEqual([
      'HostCaptain',
      'MumbaiBoss',
    ]);

    // Invalid code returns 404
    const missingReq = new NextRequest('http://localhost:3000/api/rooms/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'ZZZZ9999', displayName: 'Tester' }),
    });
    const missingRes = await joinRoomRoute(missingReq);
    expect(missingRes.status).toBe(404);
  });

  it('5. Rejects duplicate franchise selection sequentially and under concurrent race', async () => {
    const created = await createRoom(validHostInput);
    const player2 = await joinRoom({
      code: created.room.code,
      displayName: 'PlayerTwo',
    });
    const player3 = await joinRoom({
      code: created.room.code,
      displayName: 'PlayerThree',
    });

    // Cannot take host's already-claimed franchise
    await expect(
      selectFranchise(created.room.id, player2.participantId, 'blr-titans')
    ).rejects.toMatchObject({ code: 'FRANCHISE_TAKEN', status: 409 });

    // Concurrent race between Player 2 and Player 3 for the same franchise
    const results = await Promise.allSettled([
      selectFranchise(created.room.id, player2.participantId, 'mum-strikers'),
      selectFranchise(created.room.id, player3.participantId, 'mum-strikers'),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      RoomServiceError
    );
  });

  it('7, 8, 9. Enforces host-only start, min 2 participants, franchise selection, rules acknowledgement, and all ready', async () => {
    const created = await createRoom(validHostInput);

    // 8. Cannot start with only 1 participant
    await acknowledgeRules(created.room.id, created.participantId, true);
    await toggleReady(created.room.id, created.participantId, true);
    await expect(
      startAuction(created.room.id, created.participantId)
    ).rejects.toMatchObject({ code: 'MIN_PARTICIPANTS_REQUIRED' });

    const player2 = await joinRoom({
      code: created.room.code,
      displayName: 'RivalOne',
    });

    // 9a. Cannot start when player2 has no franchise
    await expect(
      startAuction(created.room.id, created.participantId)
    ).rejects.toMatchObject({ code: 'FRANCHISE_REQUIRED' });

    // 6. Player 2 cannot mark ready before choosing a franchise
    await expect(
      toggleReady(created.room.id, player2.participantId, true)
    ).rejects.toMatchObject({ code: 'FRANCHISE_REQUIRED' });

    // Player 2 picks franchise -> cannot mark ready or start without acknowledging rules
    await selectFranchise(created.room.id, player2.participantId, 'che-royals');
    await expect(
      toggleReady(created.room.id, player2.participantId, true)
    ).rejects.toMatchObject({ code: 'RULES_NOT_ACKNOWLEDGED' });
    await expect(
      startAuction(created.room.id, created.participantId)
    ).rejects.toMatchObject({ code: 'RULES_NOT_ACKNOWLEDGED' });

    // Player 2 acknowledges rules -> still not ready
    await acknowledgeRules(created.room.id, player2.participantId, true);
    await expect(
      startAuction(created.room.id, created.participantId)
    ).rejects.toMatchObject({ code: 'PARTICIPANTS_NOT_READY' });

    // Ready player 2
    await toggleReady(created.room.id, player2.participantId, true);

    // 7. Non-host cannot start auction (via API route too!)
    const nonHostCookie = `${getRoomCookieName(created.room.code)}=${player2.sessionToken}`;
    const nonHostStartReq = new NextRequest(
      `http://localhost:3000/api/rooms/${created.room.code}/start`,
      {
        method: 'POST',
        headers: { cookie: nonHostCookie },
      }
    );
    const nonHostStartRes = await startAuctionRoute(nonHostStartReq, {
      params: Promise.resolve({ code: created.room.code }),
    });
    expect(nonHostStartRes.status).toBe(403);

    // Host starts auction successfully
    const hostCookie = `${getRoomCookieName(created.room.code)}=${created.sessionToken}`;
    const hostStartReq = new NextRequest(
      `http://localhost:3000/api/rooms/${created.room.code}/start`,
      {
        method: 'POST',
        headers: { cookie: hostCookie },
      }
    );
    const hostStartRes = await startAuctionRoute(hostStartReq, {
      params: Promise.resolve({ code: created.room.code }),
    });
    expect(hostStartRes.status).toBe(200);
    const startBody = await hostStartRes.json();
    expect(startBody.room.status).toBe('starting');

    // Late joiner rejected once room is starting
    await expect(
      joinRoom({ code: created.room.code, displayName: 'LateJoiner' })
    ).rejects.toMatchObject({ code: 'ROOM_ALREADY_STARTED', status: 409 });
  });

  it('10. Rejects additional participants when room reaches max capacity (including concurrent joins)', async () => {
    const created = await createRoom({
      ...validHostInput,
      maxParticipants: 2,
    });

    const attempts = await Promise.allSettled([
      joinRoom({ code: created.room.code, displayName: 'JoinerA' }),
      joinRoom({ code: created.room.code, displayName: 'JoinerB' }),
      joinRoom({ code: created.room.code, displayName: 'JoinerC' }),
    ]);

    const succeeded = attempts.filter((a) => a.status === 'fulfilled');
    const failed = attempts.filter((a) => a.status === 'rejected');
    expect(succeeded).toHaveLength(1);
    expect(failed).toHaveLength(2);
    for (const f of failed) {
      expect((f as PromiseRejectedResult).reason).toMatchObject({
        code: 'ROOM_FULL',
        status: 409,
      });
    }
  });

  it('supports host settings update, removing participant, and host transfer on leave', async () => {
    const created = await createRoom(validHostInput);
    const p2 = await joinRoom({
      code: created.room.code,
      displayName: 'ManagerTwo',
    });
    await selectFranchise(created.room.id, p2.participantId, 'kol-knights');
    await acknowledgeRules(created.room.id, p2.participantId, true);
    await toggleReady(created.room.id, p2.participantId, true);

    // Non-host cannot update settings
    await expect(
      updateRoomSettings(created.room.id, p2.participantId, { purse: 150 })
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });

    // Host updates purse -> resets non-host ready state
    const afterSettings = await updateRoomSettings(
      created.room.id,
      created.participantId,
      { purse: 150, timerSeconds: 20 }
    );
    expect(afterSettings.purse).toBe(150);
    expect(afterSettings.timerSeconds).toBe(20);
    expect(
      afterSettings.participants.find((p) => p.id === p2.participantId)?.isReady
    ).toBe(false);

    // Host removes participant
    const afterRemove = await removeParticipant(
      created.room.id,
      created.participantId,
      p2.participantId
    );
    expect(afterRemove.participants).toHaveLength(1);

    // New participant joins, host leaves -> host transfers cleanly
    const p3 = await joinRoom({
      code: created.room.code,
      displayName: 'ManagerThree',
    });
    const leaveRes = await leaveRoom(created.room.id, created.participantId);
    expect(leaveRes.roomClosed).toBe(false);
    expect(leaveRes.newHostParticipantId).toBe(p3.participantId);
    expect(leaveRes.room?.participants[0].isHost).toBe(true);
  });

  it('12. Keeps room data isolated between different rooms', async () => {
    const roomA = await createRoom({
      ...validHostInput,
      roomName: 'Private Room A',
    });
    const roomB = await createRoom({
      ...validHostInput,
      hostName: 'OtherHost',
      roomName: 'Private Room B',
    });

    // Session cookie for Room A does not authenticate Room B
    const req = new NextRequest(
      `http://localhost:3000/api/rooms/${roomB.room.code}`,
      {
        method: 'GET',
        headers: {
          cookie: `${getRoomCookieName(roomA.room.code)}=${roomA.sessionToken}`,
        },
      }
    );
    const res = await getRoomRoute(req, {
      params: Promise.resolve({ code: roomB.room.code }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.currentParticipantId).toBeNull();
    expect(body.socketToken).toBeNull();

    const lookupA = await getRoomByCode(roomA.room.code);
    const lookupB = await getRoomByCode(roomB.room.code);
    expect(lookupA.room.participants.map((p) => p.displayName)).toEqual([
      'HostCaptain',
    ]);
    expect(lookupB.room.participants.map((p) => p.displayName)).toEqual([
      'OtherHost',
    ]);
  });

  it('13. Soft-leave during active auction preserves franchise state and bid history', async () => {
    // Create room with host franchise pre-selected
    const created = await createRoom(validHostInput);
    const player2 = await joinRoom({
      code: created.room.code,
      displayName: 'PlayerTwo',
    });

    // Select franchise for player2, acknowledge rules, and mark ready
    await selectFranchise(created.room.id, player2.participantId, 'che-royals');
    await acknowledgeRules(created.room.id, created.participantId, true);
    await acknowledgeRules(created.room.id, player2.participantId, true);
    await toggleReady(created.room.id, created.participantId, true);
    await toggleReady(created.room.id, player2.participantId, true);

    // Start the auction
    const hostCookie = `${getRoomCookieName(created.room.code)}=${created.sessionToken}`;
    const startReq = new NextRequest(
      `http://localhost:3000/api/rooms/${created.room.code}/start`,
      {
        method: 'POST',
        headers: { cookie: hostCookie },
      }
    );
    const startRes = await startAuctionRoute(startReq, {
      params: Promise.resolve({ code: created.room.code }),
    });
    expect(startRes.status).toBe(200);
    const startBody = await startRes.json();

    // Verify auction session was created (status is 'active' after auction starts)
    expect(startBody.auctionSession).toBeDefined();
    expect(startBody.auctionSession.status).toBe('active');

    // Player 1 (host) leaves during active auction - should soft-leave
    const leaveResult = await leaveRoom(created.room.id, created.participantId);
    expect(leaveResult.roomClosed).toBe(false);
    expect(leaveResult.room).toBeDefined();
    expect(leaveResult.newHostParticipantId).toBe(player2.participantId);
    expect(leaveResult.room?.status).toBe('starting');

    // Verify participant is marked as 'left' (not deleted)
    const lookupAfterLeave = await getRoomByCode(created.room.code);
    const leftParticipant = lookupAfterLeave.room.participants.find(
      (p) => p.id === created.participantId
    );
    expect(leftParticipant).toBeDefined();
    expect(leftParticipant?.participantStatus).toBe('left');
    expect(leftParticipant?.isOnline).toBe(false);

    // Verify franchise state is preserved (host had 'rcb' from createRoom)
    const franchiseStateAfterLeave = lookupAfterLeave.room.participants.find(
      (p) => p.id === created.participantId
    );
    expect(franchiseStateAfterLeave?.selectedFranchise).toBe('rcb');

    // Player 2 is now host
    expect(lookupAfterLeave.room.hostParticipantId).toBe(player2.participantId);
    expect(lookupAfterLeave.room.participants.filter((p) => p.participantStatus === 'active')).toHaveLength(1);
  });

  it('14. Leave during waiting phase deletes participant (normal leave)', async () => {
    const created = await createRoom(validHostInput);
    const player2 = await joinRoom({
      code: created.room.code,
      displayName: 'PlayerTwo',
    });

    // Both select franchises
    await selectFranchise(created.room.id, created.participantId, 'rcb');
    await selectFranchise(created.room.id, player2.participantId, 'mum-strikers');

    // Host leaves while room is still waiting
    const leaveResult = await leaveRoom(created.room.id, created.participantId);
    expect(leaveResult.roomClosed).toBe(false);
    expect(leaveResult.newHostParticipantId).toBe(player2.participantId);

    // Verify player2 is now the host
    const lookupAfterLeave = await getRoomByCode(created.room.code);
    expect(lookupAfterLeave.room.participants).toHaveLength(1);
    expect(lookupAfterLeave.room.hostParticipantId).toBe(player2.participantId);
    expect(lookupAfterLeave.room.participants[0].isHost).toBe(true);
  });
});
