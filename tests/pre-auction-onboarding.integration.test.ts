import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionSessions } from '@/db/schema';
import { mapSessionPlayerToUiPlayer, mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import { buildPoolBriefingData } from '@/lib/pool-briefing';
import {
  buildSessionOnboardingKey,
  getConfiguredAuctionRules,
  INTERACTIVE_CONTROL_HOTSPOTS,
  isInitialSessionOnboarding,
  ONBOARDING_STEPS,
} from '@/lib/pre-auction-onboarding';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import {
  completePoolIntroCountdownInSession,
  placeBidInSession,
  startPoolIntroCountdownInSession,
} from '@/lib/services/auction-service';
import {
  createSinglePlayerSession,
  getSinglePlayerSessionState,
} from '@/lib/services/single-player-service';

describe('Pre-Auction Onboarding, Ready Check & Entry Guardrails', () => {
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

  it('defines the 6 onboarding steps and 8 real auction controls', () => {
    expect(ONBOARDING_STEPS.map((s) => s.id)).toEqual([
      'welcome',
      'rules',
      'controls',
      'opponents',
      'pool',
      'ready',
    ]);
    expect(INTERACTIVE_CONTROL_HOTSPOTS.map((c) => c.id)).toEqual([
      'player-card',
      'current-bid',
      'highest-bidder',
      'auction-timer',
      'bid',
      'pass',
      'purse',
      'squad',
    ]);
  });

  it('guides a new session from onboarding through 5s countdown without early AI bids and resumes live state safely', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'ReadyRoomManager',
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
      requirePoolIntro: true,
    });

    const initialSnapshot = mapSessionToAuctionStateSnapshot(created.session);
    const catalog = created.session.players.map(mapSessionPlayerToUiPlayer);

    // 1. Fresh session starts in onboarding briefing, never immediately in live bidding
    expect(initialSnapshot.introPhase).toBe('briefing');
    expect(isInitialSessionOnboarding(initialSnapshot)).toBe(true);
    expect(created.session.timerExpiresAt).toBeNull();
    expect(created.session.nextAiActionAt).toBeNull();

    // Configured rules reflect actual engine rules
    const userFranchise = initialSnapshot.franchises.find(
      (f) => f.id === 'csk'
    );
    const rules = getConfiguredAuctionRules(initialSnapshot, userFranchise);
    expect(rules.startingPurseCrores).toBe(100);
    expect(rules.minSquadSize).toBe(15);
    expect(rules.maxSquadSize).toBe(25);
    expect(rules.maxOverseasPlayers).toBe(8);
    expect(rules.timerSeconds).toBe(15);

    // Upcoming pool matches actual remaining players without duplicates
    const briefing = buildPoolBriefingData(initialSnapshot, catalog);
    expect(briefing.stats.totalPlayers).toBeGreaterThan(0);
    expect(new Set(briefing.players.map((p) => p.id)).size).toBe(
      briefing.players.length
    );

    const sessionKey = buildSessionOnboardingKey(initialSnapshot);
    expect(sessionKey).toContain(created.room.code);

    // 2. Neither AI nor human can bid while user is in Pre-Auction Onboarding
    const aiBeforeReady = await processPendingAiTurnInSession(created.room.id, {
      forceImmediate: true,
    });
    expect(aiBeforeReady.ok).toBe(true);
    if (aiBeforeReady.ok) {
      expect(aiBeforeReady.acted).toBe(false);
      expect(aiBeforeReady.reason).toBe('NOT_ACTIVE');
    }

    const humanBidBeforeReady = await placeBidInSession(
      created.room.id,
      created.participantId
    );
    expect(humanBidBeforeReady.ok).toBe(false);
    if (!humanBidBeforeReady.ok) {
      expect(humanBidBeforeReady.code).toBe('POOL_INTRO_ACTIVE');
    }

    // 3. Click I'M READY — START AUCTION -> 5s countdown begins, AI still blocked
    const countdownStart = await startPoolIntroCountdownInSession(
      created.room.id,
      created.participantId
    );
    expect(countdownStart.ok).toBe(true);
    if (!countdownStart.ok) throw new Error(countdownStart.error);
    expect(countdownStart.session.introPhase).toBe('countdown');
    expect(countdownStart.session.introCountdownEndsAt).toBeTruthy();

    const countdownSnapshot = mapSessionToAuctionStateSnapshot(
      countdownStart.session
    );
    expect(isInitialSessionOnboarding(countdownSnapshot)).toBe(false);

    const aiDuringCountdown = await processPendingAiTurnInSession(
      created.room.id,
      { forceImmediate: true }
    );
    expect(aiDuringCountdown.ok).toBe(true);
    if (aiDuringCountdown.ok) {
      expect(aiDuringCountdown.acted).toBe(false);
      expect(aiDuringCountdown.reason).toBe('NOT_ACTIVE');
    }

    // 4. Complete countdown -> Lot #1 opens cleanly with first player intact & AI buffer
    await db
      .update(auctionSessions)
      .set({ introCountdownEndsAt: new Date(Date.now() - 300) })
      .where(eq(auctionSessions.id, created.session.id));

    const completed = await completePoolIntroCountdownInSession(
      created.room.id
    );
    expect(completed.ok).toBe(true);
    if (!completed.ok) throw new Error(completed.error);
    expect(completed.session.introPhase).toBe('none');
    expect(completed.session.currentLotSequence).toBe(1);
    expect(completed.session.currentPlayer?.playerId).toBe(
      created.session.currentPlayer?.playerId
    );
    expect(completed.session.timerExpiresAt).toBeTruthy();
    expect(completed.session.nextAiActionAt).toBeTruthy();

    // 5. Place opening bid -> resume never restarts onboarding or countdown
    const liveBid = await placeBidInSession(
      created.room.id,
      created.participantId
    );
    expect(liveBid.ok).toBe(true);

    const resumed = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    const resumedSnapshot = mapSessionToAuctionStateSnapshot(resumed.session);
    expect(resumedSnapshot.introPhase).toBe('none');
    expect(isInitialSessionOnboarding(resumedSnapshot)).toBe(false);
    expect(resumedSnapshot.currentPlayerIndex).toBe(0);
    expect(resumedSnapshot.leadingFranchiseId).toBe('csk');
    expect(resumedSnapshot.currentBid).toBe(
      created.session.currentPlayer!.basePrice
    );
  });
});
