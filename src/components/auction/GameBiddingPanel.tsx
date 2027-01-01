'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Gavel,
  Clock,
  SkipForward,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PauseCircle,
  Swords,
  ArrowRight,
  WifiOff,
} from 'lucide-react';
import type { Player } from '@/lib/types';
import type {
  AuctionFranchiseState,
  LiveAuctionStatus,
} from '@/lib/realtime/auction-types';
import { getNextBidIncrement } from '@/lib/auction-rules';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { ContextualHint } from '@/components/ui/ContextualHint';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface GameBiddingPanelProps {
  player: Player;
  auctionStatus: LiveAuctionStatus;
  currentBid: number | null;
  nextValidBid: number;
  timerSeconds: number;
  maxTimerSeconds: number;
  hammerStage: 0 | 1 | 2 | 3;
  userFranchise?: AuctionFranchiseState;
  leadingFranchise?: AuctionFranchiseState;
  passedFranchiseIds?: string[];
  activeCompetitors?: AuctionFranchiseState[];
  isBiddingWar?: boolean;
  latestCommentary?: string | null;
  aiPendingFranchise?: AuctionFranchiseState;
  hasPassed: boolean;
  isConnected: boolean;
  isDemo: boolean;
  isSinglePlayer?: boolean;
  isHost?: boolean;
  isSubmitting?: boolean;
  isPendingBid?: boolean;
  feedbackBanner?: { type: 'success' | 'error' | 'info'; message: string } | null;
  onPlaceBid: () => void;
  onPass: () => void;
  onSinglePlayerDropHammer?: () => void;
  onNextPlayer?: () => void;
  onReAuction?: () => void;
  // Demo-only simulation controls
  onSimulateRivalBid?: () => void;
  onDemoDropHammer?: () => void;
  onDemoNextPlayer?: () => void;
}

export function GameBiddingPanel({
  player,
  auctionStatus,
  currentBid,
  nextValidBid,
  timerSeconds,
  maxTimerSeconds,
  hammerStage,
  userFranchise,
  leadingFranchise,
  passedFranchiseIds = [],
  activeCompetitors = [],
  isBiddingWar = false,
  latestCommentary = null,
  aiPendingFranchise,
  hasPassed,
  isConnected,
  isDemo,
  isSinglePlayer = false,
  isHost = false,
  isSubmitting = false,
  isPendingBid = false,
  feedbackBanner,
  onPlaceBid,
  onPass,
  onSinglePlayerDropHammer,
  onNextPlayer,
  onReAuction,
  onSimulateRivalBid,
  onDemoDropHammer,
  onDemoNextPlayer,
}: GameBiddingPanelProps) {
  const { playSound } = useAudio();
  const [bidCooldownActive, setBidCooldownActive] = useState(false);
  const [bidPopKey, setBidPopKey] = useState(0);
  const [acceptedPulseKey, setAcceptedPulseKey] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevBidRef = useRef<number | null>(null);
  const prevLeadingRef = useRef<string | null>(null);

  useEffect(() => {
    setBidCooldownActive(false);
    if (cooldownRef.current) {
      clearTimeout(cooldownRef.current);
      cooldownRef.current = null;
    }
  }, [currentBid, nextValidBid, player.id]);

  useEffect(() => {
    if (currentBid !== null && currentBid !== prevBidRef.current) {
      setBidPopKey((k) => k + 1);
    }
    const nowLeadingId = leadingFranchise?.id ?? null;
    if (
      userFranchise &&
      nowLeadingId === userFranchise.id &&
      currentBid !== null &&
      !isPendingBid &&
      (prevLeadingRef.current !== userFranchise.id || prevBidRef.current !== currentBid)
    ) {
      setAcceptedPulseKey((k) => k + 1);
    }
    prevBidRef.current = currentBid;
    prevLeadingRef.current = nowLeadingId;
  }, [currentBid, leadingFranchise?.id, userFranchise, isPendingBid]);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearTimeout(cooldownRef.current);
    };
  }, []);

  const activeIncrement =
    currentBid !== null ? getNextBidIncrement(currentBid) : 0;

  const isLeading =
    Boolean(userFranchise) && leadingFranchise?.id === userFranchise?.id;
  const isLotActive = auctionStatus === 'ACTIVE';
  const isSquadFull = userFranchise
    ? userFranchise.slotsFilled >= userFranchise.totalSlots
    : false;
  const isOverseasFull = userFranchise
    ? player.isOverseas && userFranchise.overseasFilled >= userFranchise.maxOverseas
    : false;
  const canAfford = userFranchise ? userFranchise.purse >= nextValidBid : false;

  let bidDisabledReason: string | null = null;
  if (!isDemo && !isSinglePlayer && !isConnected) {
    bidDisabledReason = 'Reconnecting to live auction server...';
  } else if (!userFranchise) {
    bidDisabledReason = 'No franchise assigned (Spectator view)';
  } else if (auctionStatus === 'PAUSED') {
    bidDisabledReason = 'Auction is paused by host';
  } else if (auctionStatus === 'SOLD') {
    bidDisabledReason = 'Player sold — waiting for next lot';
  } else if (auctionStatus === 'UNSOLD') {
    bidDisabledReason = 'Player unsold — waiting for host';
  } else if (auctionStatus === 'SET_COMPLETED') {
    bidDisabledReason = 'Set completed — waiting for host to start the next set';
  } else if (auctionStatus === 'COMPLETED') {
    bidDisabledReason = 'Auction complete';
  } else if (hasPassed) {
    bidDisabledReason = 'You passed on this player';
  } else if (isLeading && !isPendingBid) {
    bidDisabledReason = 'You hold the highest bid';
  } else if (isSquadFull) {
    bidDisabledReason = 'Your squad is full';
  } else if (isOverseasFull) {
    bidDisabledReason = 'Overseas limit reached (max 8)';
  } else if (!canAfford) {
    bidDisabledReason = `Insufficient purse (Need ${formatCrores(nextValidBid)}, Have ${formatCrores(userFranchise.purse)})`;
  }

  const canBid =
    !bidDisabledReason &&
    !isSubmitting &&
    !isPendingBid &&
    !bidCooldownActive &&
    isLotActive;

  const handleSafePlaceBid = () => {
    if (!canBid) return;
    setBidCooldownActive(true);
    if (cooldownRef.current) clearTimeout(cooldownRef.current);
    cooldownRef.current = setTimeout(() => setBidCooldownActive(false), 160);
    onPlaceBid();
  };
  const canPass =
    isLotActive &&
    Boolean(userFranchise) &&
    !isLeading &&
    !hasPassed &&
    (isDemo || isSinglePlayer || isConnected) &&
    !isSubmitting;

  const isUrgent = isLotActive && timerSeconds <= 5 && timerSeconds > 3;
  const isCritical = isLotActive && timerSeconds <= 3;
  const timerPct =
    maxTimerSeconds > 0
      ? Math.max(0, Math.min(100, (timerSeconds / maxTimerSeconds) * 100))
      : 0;

  return (
    <section
      aria-label="Live Bidding Area"
      className={`w-full game-card p-4 sm:p-5 border transition-colors select-none ${
        isCritical
          ? 'border-2 border-[#FF5D68] shadow-[0_0_30px_rgba(255,93,104,0.3)]'
          : isUrgent
          ? 'border-2 border-[#FF8138] shadow-[0_0_24px_rgba(255,129,56,0.22)]'
          : 'border-[#35C5E8]/35 shadow-[0_14px_40px_rgba(0,0,0,0.65)]'
      }`}
    >
      {/* 1. Prominent Status Strip: Large Countdown Timer | Highest Bid | Next Bid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-4">
        {/* Current Highest Bid & Leading Franchise */}
        <div
          className="bg-[#071B35]/90 border-2 rounded-2xl p-3.5 flex items-center justify-between gap-2.5 transition-colors"
          style={{
            borderColor: leadingFranchise
              ? leadingFranchise.primaryColor
              : 'rgba(255,255,255,0.12)',
            boxShadow: leadingFranchise
              ? `0 0 16px ${leadingFranchise.primaryColor}30`
              : undefined,
          }}
        >
          <div className="min-w-0">
            <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/55 block">
              HIGHEST BID
            </span>
            <span
              key={`bp-bid-${bidPopKey}`}
              className="font-numbers font-black text-2xl sm:text-3xl text-[#B8F34A] leading-tight inline-block animate-bid-pop"
            >
              {currentBid !== null ? formatCrores(currentBid) : '—'}
            </span>
            <span className="font-game text-xs text-white/80 block truncate mt-0.5">
              {isPendingBid ? (
                <span
                  data-testid="optimistic-bid-pending"
                  className="text-[#FFC94A] font-bold animate-pulse"
                >
                  Confirming {leadingFranchise?.shortName ?? 'your'} bid...
                </span>
              ) : leadingFranchise ? (
                `${leadingFranchise.shortName}${leadingFranchise.isAi ? ' (AI)' : ''}`
              ) : (
                `Opens at ${formatCrores(player.basePrice)}`
              )}
            </span>
          </div>
          {leadingFranchise && (
            <FranchiseBadge
              shortName={leadingFranchise.shortName}
              primaryColor={leadingFranchise.primaryColor}
              secondaryColor={leadingFranchise.secondaryColor}
              textColor={leadingFranchise.textColor}
              size="md"
              isActive={isLotActive}
            />
          )}
        </div>

        {/* Countdown Timer — Large & High-Contrast */}
        <div
          className={`rounded-2xl p-3.5 border-2 flex flex-col justify-between transition-colors ${
            isCritical
              ? 'bg-[#FF5D68]/18 border-[#FF5D68] animate-timer-critical'
              : isUrgent
              ? 'bg-[#FF8138]/16 border-[#FF8138] animate-timer-urgent'
              : 'bg-[#071B35]/95 border-[#35C5E8]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/75 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#35C5E8]" />
              TIMER
              <ContextualHint
                title="Gavel Countdown"
                text="Every valid bid resets the countdown. At 0s, the highest bidder wins (SOLD). With no bids, the player goes UNSOLD."
              />
            </span>
            {hammerStage === 1 && !isCritical && (
              <span className="font-game font-black text-[10px] px-2 py-0.5 rounded-full bg-[#FF8138] text-white">
                GOING ONCE
              </span>
            )}
            {(isCritical || hammerStage === 2) && auctionStatus === 'ACTIVE' && (
              <span
                data-testid="timer-final-3s-badge"
                className="font-game font-black text-[10px] px-2 py-0.5 rounded-full bg-[#FF5D68] text-white animate-pulse shadow-[0_0_12px_rgba(255,93,104,0.75)]"
              >
                FINAL {timerSeconds}s!
              </span>
            )}
            {auctionStatus === 'PAUSED' && (
              <span className="font-game font-black text-[10px] px-2 py-0.5 rounded-full bg-[#FFC94A] text-[#071B35] flex items-center gap-1">
                <PauseCircle className="w-3 h-3" /> PAUSED
              </span>
            )}
          </div>

          <div className="flex items-baseline justify-between my-1">
            <span
              className={`font-numbers font-black text-3xl sm:text-4xl leading-none tracking-tight ${
                isCritical
                  ? 'text-[#FF5D68] animate-pulse'
                  : isUrgent
                  ? 'text-[#FF8138]'
                  : 'text-[#B8F34A]'
              }`}
            >
              {timerSeconds}s
            </span>
            <span className="text-xs font-numbers font-bold text-white/45">
              / {maxTimerSeconds}s
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-[#101C32] overflow-hidden border border-white/10">
            <div
              className={`h-full transition-all duration-300 rounded-full ${
                isCritical
                  ? 'bg-[#FF5D68]'
                  : isUrgent
                  ? 'bg-[#FF8138]'
                  : 'bg-[#B8F34A]'
              }`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        </div>

        {/* Next Valid Bid & Official Increment Rule */}
        <div className="bg-[#071B35]/90 border border-white/12 rounded-2xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/60 flex items-center gap-1">
              NEXT BID
              <ContextualHint
                title="Official Bid Increments"
                text="Bids increase by ₹10 Lakh when current bid is below ₹1 Crore, and by ₹25 Lakh at or above ₹1 Crore."
                align="right"
              />
            </span>
            <span className="font-numbers text-xs font-bold text-[#35C5E8]">
              {currentBid === null ? 'OPENING' : `+${formatCrores(activeIncrement)}`}
            </span>
          </div>

          <div className="font-numbers font-black text-2xl sm:text-3xl text-[#FFC94A] leading-tight my-0.5">
            {formatCrores(nextValidBid)}
          </div>

          {userFranchise ? (
            <div className="text-xs font-game text-white/65 flex items-center justify-between">
              <span>Purse:</span>
              <span
                className={`font-numbers font-black ${
                  canAfford ? 'text-[#B8F34A]' : 'text-[#FF5D68]'
                }`}
              >
                {formatCrores(userFranchise.purse)}
              </span>
            </div>
          ) : (
            <span className="text-xs font-game text-white/50">
              Spectator Mode
            </span>
          )}
        </div>
      </div>

      {/* 2. Feedback / Validation Banner (only when active — keeps arena clean) */}
      {feedbackBanner && (
        <div
          role="status"
          className={`mb-4 px-4 py-2.5 rounded-xl border text-xs font-game font-bold flex items-center gap-2 ${
            feedbackBanner.type === 'error'
              ? 'bg-[#FF5D68]/15 border-[#FF5D68]/55 text-[#FF9CA3]'
              : feedbackBanner.type === 'success'
              ? 'bg-[#B8F34A]/15 border-[#B8F34A]/55 text-[#B8F34A]'
              : 'bg-[#35C5E8]/15 border-[#35C5E8]/55 text-[#84E2F7]'
          }`}
        >
          {feedbackBanner.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedbackBanner.message}</span>
        </div>
      )}
      {!feedbackBanner && latestCommentary && isBiddingWar && (
        <div className="mb-4 px-4 py-2 rounded-xl border bg-[#FF5D68]/10 border-[#FF5D68]/40 text-xs font-game font-bold flex items-center justify-between gap-2 text-[#FF9CA3]">
          <span className="truncate">{latestCommentary}</span>
          <span className="shrink-0 text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#FF5D68]/25 border border-[#FF5D68]/45">
            WAR • {activeCompetitors.length} TEAMS
          </span>
        </div>
      )}

      {/* 3. Large Primary Controls: Separated BID & PASS to prevent misclicks */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 sm:gap-5 items-start">
        <div className="sm:col-span-8">
          <div className="relative">
            {acceptedPulseKey > 0 && isLeading && !isPendingBid && isLotActive && (
              <span
                key={`accepted-ring-${acceptedPulseKey}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-[#B8F34A] animate-bid-accepted-ring"
              />
            )}
            <button
              type="button"
              disabled={!canBid}
              onClick={handleSafePlaceBid}
              onMouseEnter={() => {
                if (canBid) playSound('button-hover');
              }}
              data-testid="desktop-bid-btn"
              className={`arcade-btn touch-manipulation select-none w-full min-h-[60px] py-4 px-6 text-lg sm:text-xl flex items-center justify-center gap-3 tracking-wide transition-transform duration-100 ${
                isPendingBid
                  ? 'bg-[#FFC94A]/20 text-[#FFC94A] border-2 border-[#FFC94A] shadow-[0_0_20px_rgba(255,201,74,0.3)] cursor-wait'
                  : canBid
                  ? 'arcade-btn-green hover:-translate-y-0.5 active:scale-[0.97]'
                  : 'bg-[#101C32] text-white/45 border-white/15 shadow-none cursor-not-allowed active:transform-none'
              }`}
            >
            {isPendingBid ? (
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            ) : !isDemo && !isSinglePlayer && !isConnected ? (
              <WifiOff className="w-5 h-5 shrink-0" />
            ) : (
              <Gavel className="w-5 h-5 shrink-0" />
            )}
            <span className="uppercase whitespace-nowrap">
              {isPendingBid ? (
                <span data-testid="bid-confirming-state">
                  PLACING {formatCrores(currentBid ?? nextValidBid)}...
                </span>
              ) : isLeading
                ? 'YOU HOLD TOP BID'
                : !canAfford && userFranchise && isLotActive
                ? `INSUFFICIENT PURSE (${formatCrores(nextValidBid)})`
                : currentBid !== null
                ? `PLACE BID ${formatCrores(nextValidBid)} (+${formatCrores(activeIncrement)})`
                : `PLACE BID ${formatCrores(nextValidBid)}`}
            </span>
          </button>
          </div>
          {bidDisabledReason && (
            <p className="text-xs font-game text-center sm:text-left text-[#FFC94A]/90 mt-2">
              {bidDisabledReason}
            </p>
          )}
        </div>

        <div className="sm:col-span-4 flex flex-col">
          <div className="sm:pl-4 sm:border-l sm:border-white/10">
            <button
              type="button"
              disabled={!canPass}
              onClick={() => {
                if (!canPass) return;
                onPass();
              }}
              onMouseEnter={() => {
                if (canPass) playSound('button-hover');
              }}
              className={`arcade-btn touch-manipulation select-none w-full min-h-[60px] py-4 px-4 text-sm sm:text-base flex items-center justify-center gap-2 ${
                canPass
                  ? 'arcade-btn-dark text-white/90 border-white/25 hover:border-[#FF8138] hover:text-[#FFC09A]'
                  : 'bg-[#0B1628] text-white/35 border-white/10 shadow-none cursor-not-allowed active:transform-none'
              }`}
            >
              <SkipForward className="w-4 h-4 shrink-0" />
              <span>{hasPassed ? 'PASSED' : 'PASS / SKIP'}</span>
            </button>
            <div className="flex items-center justify-center gap-1 mt-2 text-[11px] text-white/50 font-game">
              <span>{hasPassed ? 'Sitting out this lot' : 'Sit out this player'}</span>
              <ContextualHint
                title="Pass / Skip"
                text="Passing lets you sit out the current player. If all other teams pass, the current leader wins immediately."
                align="right"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4. Single-Player Controls (AI turn indicator + Drop Hammer) */}
      {isSinglePlayer && isLotActive && (
        <div className="mt-4 pt-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-game font-bold uppercase tracking-wider">
            <span className="text-[#35C5E8]">
              {aiPendingFranchise
                ? `${aiPendingFranchise.shortName} AI is considering...`
                : 'AI rivals ready'}
            </span>
            {passedFranchiseIds.length > 0 && (
              <span className="text-white/55">
                • Passed:{' '}
                {passedFranchiseIds
                  .map((id) => id.toUpperCase())
                  .join(', ')}
              </span>
            )}
          </div>
          {onSinglePlayerDropHammer && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onSinglePlayerDropHammer}
              className="arcade-btn arcade-btn-dark px-4 py-2 text-xs text-[#B8F34A] border-[#B8F34A]/40 hover:border-[#B8F34A] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              DROP HAMMER NOW
            </button>
          )}
        </div>
      )}

      {/* 4b. Host Lot-Resolved Controls (clearly separated from bidding area) */}
      {!isDemo &&
        isHost &&
        (auctionStatus === 'SOLD' || auctionStatus === 'UNSOLD') &&
        onNextPlayer && (
          <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-game font-black uppercase tracking-wider text-[#FFC94A]">
              {auctionStatus === 'SOLD'
                ? 'HOST • LOT SOLD — READY FOR NEXT PLAYER'
                : 'HOST • LOT UNSOLD — ADVANCE OR RE-AUCTION'}
            </span>
            <div className="flex items-center gap-3">
              {auctionStatus === 'UNSOLD' && onReAuction && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onReAuction}
                  className="arcade-btn arcade-btn-orange px-4 py-2.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  RE-AUCTION
                </button>
              )}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onNextPlayer}
                className="arcade-btn arcade-btn-cyan px-5 py-2.5 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>NEXT PLAYER</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

      {/* 5. Demo-Only Simulator Bar */}
      {isDemo && (
        <div className="mt-3.5 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-game font-black uppercase tracking-wider text-[#FF8138]">
            DEMO CONTROLS (LOCAL PRACTICE)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {onSimulateRivalBid && (
              <button
                type="button"
                disabled={!isLotActive}
                onClick={onSimulateRivalBid}
                className="arcade-btn arcade-btn-orange px-3 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Swords className="w-3.5 h-3.5" />
                <span>RIVAL COUNTER-BID</span>
              </button>
            )}
            {onDemoDropHammer && (
              <button
                type="button"
                disabled={!isLotActive}
                onClick={onDemoDropHammer}
                className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs text-[#B8F34A] border-[#B8F34A]/40 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                END LOT NOW
              </button>
            )}
            {onDemoNextPlayer && (
              <button
                type="button"
                onClick={onDemoNextPlayer}
                className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs text-[#35C5E8] border-[#35C5E8]/40 flex items-center gap-1"
              >
                <span>NEXT PLAYER</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
