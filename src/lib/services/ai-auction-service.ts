import { and, eq } from 'drizzle-orm';
import { runDbOperation } from '@/db';
import { classifyDbError } from '@/lib/db/resilience';
import {
  auctionBids,
  auctionFranchiseStates,
  auctionPlayers,
  auctionSessions,
  participants,
  players,
  rooms,
  type AiDifficulty,
  type AuctionActivityMetadata,
} from '@/db/schema';
import { calculateNextValidBid, croresToInr } from '@/lib/auction-rules';
import { getFranchiseById } from '@/lib/franchises';
import { decideAiAction } from '@/lib/ai/decision-engine';
import { pickNextEligibleAiFranchise } from '@/lib/ai/ai-scheduler';
import { PlayerScarcityService } from '@/lib/ai/player-scarcity-service';
import { recordGameplayEventSafe } from '@/lib/services/operations-service';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import { emitInternalRoomEvent } from '@/lib/realtime/internal-emit';
import type {
  AiBidDecision,
  AiDecisionConfig,
  PurchasedPlayerDetail,
} from '@/lib/ai/ai-types';
import {
  buildSessionSnapshot,
  executeBidInTx,
  executePassInTx,
  getOverseasCountByFranchiseInTx,
  resolveCurrentLotInTx,
  syncAiScheduleInTx,
  type DbMutationResult,
  type PublicAuctionSessionSnapshot,
} from '@/lib/services/auction-service';

export interface ProcessAiTurnOptions {
  /** Guard against stale client/scheduler triggers from an older auction state version. */
  expectedStateVersion?: number;
  /** Bypass wall-clock delay check (used by deterministic integration tests & simulations). */
  forceImmediate?: boolean;
  /** Skip building a full 300-player snapshot when returning TOO_EARLY (saves 6 DB queries). */
  skipSnapshotWhenTooEarly?: boolean;
  /** Optional decision parameter overrides (e.g. for testing or Phase 3 tuning). */
  configOverrides?: Partial<AiDecisionConfig>;
  /** Test-only hook to simulate an unexpected AI evaluation failure and verify safe fallback. */
  injectEvaluationFailureForTest?: () => void;
}

export type ProcessAiTurnResult<TSession = PublicAuctionSessionSnapshot> =
  | {
      ok: true;
      acted: boolean;
      reason:
        | 'AI_BID'
        | 'AI_PASS'
        | 'LOT_RESOLVED'
        | 'STALE_STATE'
        | 'TOO_EARLY'
        | 'NOT_ACTIVE'
        | 'NO_PENDING_AI';
      decision?: AiBidDecision;
      session: TSession;
      nextAiActionAt?: string | null;
      serverNow?: string;
      resolvedOutcome?: DbMutationResult['resolvedOutcome'];
    }
  | {
      ok: false;
      code: string;
      error: string;
    };

/**
 * Authoritatively evaluates and executes at most ONE pending AI turn for a single-player session.
 * Uses `SELECT ... FOR UPDATE` + `stateVersion` guards so stale or concurrent ticks never conflict.
 */
export async function processPendingAiTurnInSession(
  roomId: string,
  options: ProcessAiTurnOptions & { skipSnapshotWhenTooEarly: true }
): Promise<ProcessAiTurnResult<PublicAuctionSessionSnapshot | undefined>>;
export async function processPendingAiTurnInSession(
  roomId: string,
  options?: ProcessAiTurnOptions
): Promise<ProcessAiTurnResult<PublicAuctionSessionSnapshot>>;
export async function processPendingAiTurnInSession(
  roomId: string,
  options?: ProcessAiTurnOptions
): Promise<ProcessAiTurnResult<PublicAuctionSessionSnapshot | undefined>> {
  let attemptedFranchiseId: string | null = null;

  try {
    const result: ProcessAiTurnResult<PublicAuctionSessionSnapshot | undefined> =
      await runDbOperation(
        (db) =>
          db.transaction(async (tx) => {
      const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
      if (!room) {
        return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
      }

      if (!['single_player', 'multiplayer'].includes(room.gameMode)) {
        return {
          ok: false,
          code: 'INVALID_GAME_MODE',
          error: 'AI turns only run in single-player or multiplayer sessions.',
        };
      }

      const [session] = await tx
        .select()
        .from(auctionSessions)
        .where(eq(auctionSessions.roomId, roomId))
        .for('update');

      if (!session) {
        return {
          ok: false,
          code: 'AUCTION_NOT_INITIALIZED',
          error: 'Auction session has not been initialized.',
        };
      }

      // For multiplayer, check if there are AI participants that need to be scheduled
      if (room.gameMode === 'multiplayer') {
        const activeFranchises = await tx
          .select()
          .from(auctionFranchiseStates)
          .where(eq(auctionFranchiseStates.auctionSessionId, session.id));
        const aiParticipants = activeFranchises.filter(f => f.isAi && f.participantStatus === 'active');

        // If there are no AI participants in multiplayer mode, nothing to do
        if (aiParticipants.length === 0) {
          const snapshot = (await buildSessionSnapshot(tx, room))!;
          return {
            ok: true,
            acted: false,
            reason: 'NO_PENDING_AI',
            session: snapshot,
          };
        }
      }

      if (
        session.status !== 'active' ||
        session.introPhase === 'briefing' ||
        (session.introPhase === 'countdown' &&
          (!session.introCountdownEndsAt ||
            Date.now() < session.introCountdownEndsAt.getTime()))
      ) {
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return {
          ok: true,
          acted: false,
          reason: 'NOT_ACTIVE',
          session: snapshot,
        };
      }

      if (session.introPhase === 'countdown') {
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return {
          ok: true,
          acted: false,
          reason: 'NOT_ACTIVE',
          session: snapshot,
        };
      }

      if (
        options?.expectedStateVersion !== undefined &&
        session.stateVersion !== options.expectedStateVersion
      ) {
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return {
          ok: true,
          acted: false,
          reason: 'STALE_STATE',
          session: snapshot,
        };
      }

      const nowMs = Date.now();
      if (
        !options?.forceImmediate &&
        session.timerExpiresAt &&
        nowMs >= session.timerExpiresAt.getTime()
      ) {
        const resolvedOutcome = await resolveCurrentLotInTx(tx, session);
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return {
          ok: true,
          acted: Boolean(resolvedOutcome),
          reason: 'LOT_RESOLVED',
          session: snapshot,
          resolvedOutcome,
        };
      }

      if (
        !options?.forceImmediate &&
        session.nextAiActionAt &&
        nowMs < session.nextAiActionAt.getTime()
      ) {
        const snapshot = options?.skipSnapshotWhenTooEarly
          ? undefined
          : (await buildSessionSnapshot(tx, room))!;
        return {
          ok: true,
          acted: false,
          reason: 'TOO_EARLY',
          session: snapshot,
          nextAiActionAt: session.nextAiActionAt.toISOString(),
          serverNow: new Date(nowMs).toISOString(),
        };
      }

      const [lotRow] = await tx
        .select({
          auctionPlayer: auctionPlayers,
          player: players,
        })
        .from(auctionPlayers)
        .innerJoin(players, eq(auctionPlayers.playerId, players.id))
        .where(
          and(
            eq(auctionPlayers.auctionSessionId, session.id),
            eq(auctionPlayers.sequenceNumber, session.currentLotSequence)
          )
        )
        .for('update');

      if (!lotRow || lotRow.auctionPlayer.status !== 'active') {
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return {
          ok: true,
          acted: false,
          reason: 'NOT_ACTIVE',
          session: snapshot,
        };
      }

      const allFranchises = await tx
        .select()
        .from(auctionFranchiseStates)
        .where(eq(auctionFranchiseStates.auctionSessionId, session.id))
        .for('update');

      const overseasCounts = lotRow.player.isOverseas
        ? await getOverseasCountByFranchiseInTx(tx, session.id)
        : new Map<string, number>();

      const passedSet = new Set(session.passedFranchiseIds ?? []);
      let targetState = session.aiPendingFranchiseId
        ? allFranchises.find(
            (f) =>
              f.franchiseId === session.aiPendingFranchiseId &&
              f.isAi &&
              f.participantStatus === 'active' &&
              f.franchiseId !== session.leadingFranchiseId &&
              !passedSet.has(f.franchiseId)
          )
        : undefined;

      if (!targetState) {
        const nextPick = pickNextEligibleAiFranchise(
          allFranchises.map((f) => ({
            franchiseId: f.franchiseId,
            isAi: f.isAi,
            participantStatus: f.participantStatus,
            remainingSquadSlots: f.remainingSquadSlots,
            overseasCount: overseasCounts.get(f.franchiseId) ?? 0,
          })),
          {
            leadingFranchiseId: session.leadingFranchiseId,
            passedFranchiseIds: session.passedFranchiseIds ?? [],
            isOverseasPlayer: lotRow.player.isOverseas,
          }
        );
        if (nextPick) {
          targetState = allFranchises.find(
            (f) => f.franchiseId === nextPick.franchiseId
          );
        }
      }

      if (!targetState) {
        await tx
          .update(auctionSessions)
          .set({
            nextAiActionAt: null,
            aiPendingFranchiseId: null,
          })
          .where(eq(auctionSessions.id, session.id));
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return {
          ok: true,
          acted: false,
          reason: 'NO_PENDING_AI',
          session: snapshot,
        };
      }

      attemptedFranchiseId = targetState.franchiseId;

      const [aiParticipant] = await tx
        .select()
        .from(participants)
        .where(eq(participants.id, targetState.participantId));

      if (!aiParticipant || !aiParticipant.isAi) {
        await syncAiScheduleInTx(tx, session, {
          franchiseStates: allFranchises,
          overseasCountByFranchise: overseasCounts,
          isOverseasPlayer: lotRow.player.isOverseas,
          playerId: lotRow.player.id,
          playerName: lotRow.player.fullName,
        });
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return {
          ok: true,
          acted: false,
          reason: 'NO_PENDING_AI',
          session: snapshot,
        };
      }

      if (options?.injectEvaluationFailureForTest) {
        options.injectEvaluationFailureForTest();
      }

      const currentBidNum =
        session.currentBid !== null ? Number(session.currentBid) : null;
      const basePriceNum = Number(lotRow.auctionPlayer.basePrice);
      const nextValidBidCrores = calculateNextValidBid(
        currentBidNum,
        basePriceNum
      );
      const nextValidBidInr = croresToInr(nextValidBidCrores);
      const meta = getFranchiseById(targetState.franchiseId);

      // Load session lot overview once per AI turn to give the decision engine full
      // awareness of purchased players (roles/styles/spend) and remaining upcoming pool scarcity.
      const sessionLots = await tx
        .select({
          status: auctionPlayers.status,
          winningFranchiseId: auctionPlayers.winningFranchiseId,
          finalSellingPriceInr: auctionPlayers.finalSellingPriceInr,
          playerId: players.id,
          primaryRole: players.primaryRole,
          bowlingStyle: players.bowlingStyle,
          isOverseas: players.isOverseas,
          isCapped: players.isCapped,
        })
        .from(auctionPlayers)
        .innerJoin(players, eq(auctionPlayers.playerId, players.id))
        .where(eq(auctionPlayers.auctionSessionId, session.id));

      const remainingPool = PlayerScarcityService.summarizeRemainingPool(
        sessionLots.filter(
          (row) => row.status === 'upcoming' || row.status === 'active'
        )
      );

      const purchasedPlayers: PurchasedPlayerDetail[] = sessionLots
        .filter(
          (row) =>
            row.status === 'sold' &&
            row.winningFranchiseId === targetState.franchiseId
        )
        .map((row) => ({
          playerId: row.playerId,
          primaryRole: row.primaryRole,
          bowlingStyle: row.bowlingStyle ?? null,
          isOverseas: row.isOverseas,
          isCapped: row.isCapped,
          priceInr: row.finalSellingPriceInr ?? 0,
        }));

      const currentLotBidRows = await tx
        .select({
          franchiseId: auctionBids.franchiseId,
        })
        .from(auctionBids)
        .where(
          and(
            eq(auctionBids.auctionSessionId, session.id),
            eq(auctionBids.playerId, lotRow.player.id)
          )
        );
      const biddersInLot = Array.from(
        new Set(currentLotBidRows.map((b) => b.franchiseId))
      );
      const activeCompetitorCount = Math.max(
        biddersInLot.filter((fid) => !passedSet.has(fid)).length,
        allFranchises.filter(
          (f) =>
            f.participantStatus === 'active' &&
            f.remainingSquadSlots > 0 &&
            !passedSet.has(f.franchiseId)
        ).length > 1
          ? Math.min(3, biddersInLot.length + (session.leadingFranchiseId ? 1 : 0))
          : 0
      );

      const decision = decideAiAction(
        {
          playerId: lotRow.player.id,
          playerCode: lotRow.player.playerCode,
          fullName: lotRow.player.fullName,
          setCode: lotRow.player.setCode,
          playerTier: lotRow.player.playerTier,
          nationality: lotRow.player.nationality,
          priceTier: lotRow.player.priceTier,
          primaryRole: lotRow.player.primaryRole,
          battingStyle: lotRow.player.battingStyle,
          bowlingStyle: lotRow.player.bowlingStyle ?? null,
          isCapped: lotRow.player.isCapped,
          isOverseas: lotRow.player.isOverseas,
          age: lotRow.player.age ?? null,
          basePriceCrores: basePriceNum,
          basePriceInr: lotRow.auctionPlayer.basePriceInr,
          stats: lotRow.player.stats ?? null,
          auctionTier: lotRow.player.auctionTier,
          playerRating: lotRow.player.playerRating,
          reputationScore: lotRow.player.reputationScore,
          battingImpact: lotRow.player.battingImpact,
          bowlingImpact: lotRow.player.bowlingImpact,
          allRoundValue: lotRow.player.allRoundValue,
          consistencyScore: lotRow.player.consistencyScore,
          roleScarcity: lotRow.player.roleScarcity,
          expectedAuctionValue: Number(lotRow.player.expectedAuctionValue),
          minimumCompetitiveValue: Number(lotRow.player.minimumCompetitiveValue),
          maximumCompetitiveValue: Number(lotRow.player.maximumCompetitiveValue),
        },
        {
          franchiseId: targetState.franchiseId,
          shortName: meta?.shortName ?? targetState.franchiseId.toUpperCase(),
          participantId: targetState.participantId,
          aiIdentifier:
            targetState.aiIdentifier ?? `ai-${targetState.franchiseId}`,
          difficulty:
            (targetState.aiDifficulty as AiDifficulty | null) ??
            (session.aiDifficulty as AiDifficulty | null) ??
            'medium',
          participantStatus: targetState.participantStatus,
          remainingPurseInr: targetState.remainingPurseInr,
          initialPurseInr: targetState.initialPurseInr,
          playersPurchased: targetState.playersPurchased,
          remainingSquadSlots: targetState.remainingSquadSlots,
          overseasCount: overseasCounts.get(targetState.franchiseId) ?? 0,
          purchasedPlayers,
        },
        {
          currentBidCrores: currentBidNum,
          currentBidInr: session.currentBidInr ?? null,
          leadingFranchiseId: session.leadingFranchiseId ?? null,
          passedFranchiseIds: session.passedFranchiseIds ?? [],
          nextValidBidCrores,
          nextValidBidInr,
          activeCompetitorCount,
          biddersInLot,
          bidCountInLot: currentLotBidRows.length,
          sessionId: session.id,
          sessionStrategyState: session.aiStrategyState ?? null,
        },
        {
          minSquadSize: session.minSquadSize,
          maxSquadSize: session.maxSquadSize,
          ...(options?.configOverrides ?? {}),
        },
        { remainingPool }
      );

      const resolvedDifficulty: AiDifficulty =
        (targetState.aiDifficulty as AiDifficulty | null) ??
        (session.aiDifficulty as AiDifficulty | null) ??
        'medium';
      const decisionTimestamp = new Date().toISOString();

      const decisionMetadata: AuctionActivityMetadata = {
        headline: decision.explanation.headline,
        reasons: decision.explanation.reasons.slice(0, 3),
        evaluationVersion: decision.cricketEvaluation.configVersion,
        personalityId: decision.personality.personalityId,
        personalityName: decision.personality.personalityName,
        personalityVersion: decision.personality.configVersion,
        difficulty: resolvedDifficulty,
        squadMissingRoles: decision.squadAnalysis.missingRoles,
        currentBidCrores: currentBidNum,
        qualityScore: decision.valuation.generalPlayerQuality,
        franchiseValueScore: decision.valuation.franchiseSpecificValue,
        budgetReserveCrores: Number(
          (decision.budgetPlan.protectedReserveInr / 10_000_000).toFixed(2)
        ),
        confidenceLevel: decision.cricketEvaluation.confidenceLevel,
        dataCompleteness: decision.cricketEvaluation.dataCompleteness,
        priorityTier: decision.valuation.priorityTier,
        roleNeedScore:
          decision.squadAnalysis.roleNeedScores[lotRow.player.primaryRole] ?? 50,
        scarcityScore: decision.scarcity.scarcityScore,
        reasonCode: decision.eligibility.reasonCode,
        decisionTimestamp,
      };

      console.info(
        `[ai-auction] session=${session.id} lot=${session.currentLotSequence} ai=${decision.aiIdentifier} personality=${decision.personality.personalityId} difficulty=${resolvedDifficulty} action=${decision.action} bid=${nextValidBidCrores} maxWtp=${decision.evaluation.maxWillingnessCrores} reserveCr=${decisionMetadata.budgetReserveCrores} quality=${decision.valuation.generalPlayerQuality} fitScore=${decision.valuation.franchiseSpecificValue} reason=${decision.eligibility.reasonCode ?? 'OK'}`
      );

      if (decision.action === 'BID') {
        const bidRes = await executeBidInTx(
          tx,
          room,
          session,
          aiParticipant,
          targetState,
          lotRow,
          {
            expectedAmount: nextValidBidCrores,
            overrideAiDelayMs: options?.forceImmediate ? 0 : undefined,
            activityMetadata: decisionMetadata,
            allFranchises,
          }
        );

        if (bidRes.ok) {
          return {
            ok: true,
            acted: true,
            reason: bidRes.resolvedOutcome ? 'LOT_RESOLVED' : 'AI_BID',
            decision,
            session: bidRes.session,
            resolvedOutcome: bidRes.resolvedOutcome,
          };
        }
        // If bid execution rejected (e.g. edge budget/limit), safely pass instead of stalling
        console.warn(
          `[ai-auction] AI bid rejected (${bidRes.code}); falling back to safe pass for ${targetState.franchiseId}`
        );
      }

      const passRes = await executePassInTx(
        tx,
        room,
        session,
        targetState,
        lotRow,
        allFranchises,
        {
          actorName: aiParticipant.displayName,
          isAi: true,
          overrideAiDelayMs: options?.forceImmediate ? 0 : undefined,
          activityMetadata: decisionMetadata,
        }
      );

      if (!passRes.ok) {
        // Failed pass (e.g., already passed, cannot pass while leading) - no state change, no broadcast
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return {
          ok: true,
          acted: false,
          reason: 'NOT_ACTIVE',
          decision,
          session: snapshot,
        };
      }

      return {
        ok: true,
        acted: true,
        reason: passRes.resolvedOutcome ? 'LOT_RESOLVED' : 'AI_PASS',
        decision,
        session: passRes.session,
        resolvedOutcome: passRes.resolvedOutcome,
      };
        }),
      { operationName: 'ai-turn' }
    );

    if (result.ok && result.acted && result.session) {
      try {
        await emitInternalRoomEvent(roomId, 'auction:state', {
          auction: mapSessionToAuctionStateSnapshot(result.session),
        });
      } catch (emitErr) {
        console.warn(
          `[ai-auction] Failed to broadcast committed AI turn for room=${roomId}:`,
          emitErr
        );
      }
    }

    return result;
  } catch (err) {
    const dbClassification = classifyDbError(err);
    if (
      dbClassification.category === 'DATABASE_URL_INVALID' ||
      dbClassification.category === 'DB_QUOTA_EXCEEDED' ||
      dbClassification.category === 'DB_COMPUTE_WAKING' ||
      dbClassification.category === 'DB_CONNECTION_FAILED' ||
      dbClassification.category === 'DB_SCHEMA_NOT_READY'
    ) {
      throw err;
    }

    console.error(
      `[ai-auction] AI turn failed safely for room=${roomId} franchise=${attemptedFranchiseId}:`,
      err
    );
    // Safely record error with room's actual game mode
    try {
      const [errorRoom] = await runDbOperation((db) =>
        db.select().from(rooms).where(eq(rooms.id, roomId))
      );
      await recordGameplayEventSafe({
        eventType: 'ai_decision_error',
        severity: 'error',
        gameMode: errorRoom?.gameMode ?? 'multiplayer',
        roomId,
        message: `AI turn fallback triggered for ${attemptedFranchiseId ?? 'unknown'}: ${err instanceof Error ? err.message : 'unknown error'}`,
      });
    } catch {
      // Fallback to multiplayer mode if room fetch fails
      await recordGameplayEventSafe({
        eventType: 'ai_decision_error',
        severity: 'error',
        gameMode: 'multiplayer',
        roomId,
        message: `AI turn fallback triggered for ${attemptedFranchiseId ?? 'unknown'}: ${err instanceof Error ? err.message : 'unknown error'}`,
      });
    }
    // Recovery transaction: pass the failing AI safely so the auction never freezes
    if (attemptedFranchiseId) {
      try {
        const fallback = await runDbOperation(
          (db) =>
            db.transaction(async (tx) => {
          const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
          const [session] = await tx
            .select()
            .from(auctionSessions)
            .where(eq(auctionSessions.roomId, roomId))
            .for('update');
          if (!room || !session || session.status !== 'active') return null;
          const [lotRow] = await tx
            .select({ auctionPlayer: auctionPlayers, player: players })
            .from(auctionPlayers)
            .innerJoin(players, eq(auctionPlayers.playerId, players.id))
            .where(
              and(
                eq(auctionPlayers.auctionSessionId, session.id),
                eq(auctionPlayers.sequenceNumber, session.currentLotSequence)
              )
            );
          const allFranchises = await tx
            .select()
            .from(auctionFranchiseStates)
            .where(eq(auctionFranchiseStates.auctionSessionId, session.id));
          const caller = allFranchises.find(
            (f) => f.franchiseId === attemptedFranchiseId
          );
          if (!lotRow || !caller || session.leadingFranchiseId === caller.franchiseId) {
            return null;
          }
          return executePassInTx(tx, room, session, caller, lotRow, allFranchises, {
            isAi: true,
          });
        }),
          { operationName: 'ai-turn-fallback-pass' }
        );

        if (fallback?.ok && fallback.session) {
          try {
            await emitInternalRoomEvent(roomId, 'auction:state', {
              auction: mapSessionToAuctionStateSnapshot(fallback.session),
            });
          } catch (emitErr) {
            console.warn(
              `[ai-auction] Failed to broadcast fallback AI pass for room=${roomId}:`,
              emitErr
            );
          }
          return {
            ok: true,
            acted: true,
            reason: fallback.resolvedOutcome ? 'LOT_RESOLVED' : 'AI_PASS',
            session: fallback.session,
            resolvedOutcome: fallback.resolvedOutcome,
          };
        }
      } catch (recoveryErr) {
        console.error('[ai-auction] Safe pass fallback also failed:', recoveryErr);
      }
    }

    return {
      ok: false,
      code: 'AI_TURN_FAILED',
      error: 'AI turn failed safely without corrupting auction state.',
    };
  }
}
