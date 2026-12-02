import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { setupTestDatabase } from './helpers/test-db';
import { SOUND_PATHS, MUSIC_PATHS } from '@/lib/audio-manager';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import {
  advanceNextPlayerInSession,
  getAuctionSessionByRoomId,
  placeBidInSession,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';

describe('Phase 5 Solo Experience, Insights, Franchise Fit & Audio Assets', () => {
  let cleanupDb: () => Promise<void>;

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  it('verifies every configured audio asset in SOUND_PATHS and MUSIC_PATHS exists on disk under public/', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const [key, relPath] of Object.entries(SOUND_PATHS)) {
      const fullPath = path.join(publicDir, relPath.replace(/^\//, ''));
      expect(fs.existsSync(fullPath), `Missing audio asset for ${key}: ${fullPath}`).toBe(true);
    }
    for (const [key, relPath] of Object.entries(MUSIC_PATHS)) {
      const fullPath = path.join(publicDir, relPath.replace(/^\//, ''));
      expect(fs.existsSync(fullPath), `Missing music asset for ${key}: ${fullPath}`).toBe(true);
    }
  });

  it('provides authoritative player insights, human franchise fit, non-sensitive AI public roster gaps, and reload persistence without exposing secrets', async () => {
    const solo = await createSinglePlayerSession({
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'medium',
      playerName: 'CaptainCSK',
      rulesAcknowledged: true,
    });

    const initialUi = mapSessionToAuctionStateSnapshot(solo.session);
    expect(initialUi.soloInsight).toBeDefined();
    expect(initialUi.soloInsight?.hasVerifiedStats).toBe(false);
    expect(initialUi.soloInsight?.recentFormScore).toBeNull();
    expect(initialUi.soloInsight?.humanSquadNeeds?.countsByRole).toBeDefined();
    expect(initialUi.soloInsight?.humanSquadNeeds?.recommendedFitSummary).toBeTypeOf('string');
    expect(initialUi.soloInsight?.aiPublicSquadFits).toHaveLength(3);

    // Ensure no hidden willingness-to-pay or internal multiplier fields exist on public AI fit or activity items
    const insightSerialized = JSON.stringify(initialUi.soloInsight);
    expect(insightSerialized).not.toContain('maxWillingness');
    expect(insightSerialized).not.toContain('spendableBudgetInr');

    // Human wins first player via authoritative backend bid + resolution -> verify squad & fit update
    const basePrice = solo.session.currentPlayer!.basePrice;
    const humanBid = await placeBidInSession(
      solo.room.id,
      solo.participantId,
      basePrice
    );
    expect(humanBid.ok).toBe(true);

    // Let one AI respond cleanly so activity feed carries post-decision metadata
    const aiTurn = await processPendingAiTurnInSession(solo.room.id, {
      forceImmediate: true,
    });
    expect(aiTurn.ok).toBe(true);

    const settled = await resolveCurrentLotInSession(solo.room.id);
    expect(settled.ok).toBe(true);
    if (!settled.ok) throw new Error(settled.error);

    const nextLot = await advanceNextPlayerInSession(
      solo.room.id,
      solo.participantId
    );
    expect(nextLot.ok).toBe(true);

    // Simulate page refresh / reload from DB
    const reloadedSession = (await getAuctionSessionByRoomId(solo.room.id))!;
    const reloadedUi = mapSessionToAuctionStateSnapshot(reloadedSession);
    expect(reloadedUi.soloInsight?.playerId).toBe(
      reloadedSession.currentPlayer?.playerId
    );

    const soldCountTotal = reloadedUi.franchises.reduce(
      (acc, f) => acc + f.slotsFilled,
      0
    );
    expect(soldCountTotal).toBeGreaterThanOrEqual(1);

    // Multiplayer session remains strictly untouched and never includes soloInsight
    const host = await createRoom({
      hostName: 'MpHost5',
      roomName: 'MpRoom5',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'mi',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'MpGuest5',
      franchiseId: 'rcb',
    });
    await selectFranchise(host.room.id, guest.participantId, 'rcb');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);
    await startAuction(host.room.id, host.participantId, { initialSetCode: 'A' });
    const mpUi = mapSessionToAuctionStateSnapshot(
      (await getAuctionSessionByRoomId(host.room.id))!
    );
    expect(mpUi.soloInsight).toBeNull();
  });
});
