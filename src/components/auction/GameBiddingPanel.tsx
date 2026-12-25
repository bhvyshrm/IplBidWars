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
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setBidCooldownActive(false);
    if (cooldownRef.current) {
      clearTimeout(cooldownRef.current);
      cooldownRef.current = null;
    }
  }, [currentBid, nextValidBid, player.id]);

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
      className={`w-full game-card p-3.5 sm:p-5 border-2 transition-colors select-none ${
        isCritical
          ? 'border-[#FF5D68] shadow-[0_0_30px_rgba(255,93,104,0.3)]'
          : isUrgent
          ? 'border-[#FF8138] shadow-[0_0_24px_rgba(255,129,56,0.22)]'
          : 'border-[#35C5E8]/45 shadow-[0_14px_40px_rgba(0,0,0,0.75)]'
      }`}
    >
      {/* 1. Prominent Status Strip: Highest Bid | Countdown Timer | Next Bid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 mb-3.5">
        {/* Current Highest Bid & Leading Franchise */}
        <div
          className="bg-[#071B35]/95 border-2 rounded-2xl p-3 flex items-center justify-between gap-2 transition-colors"
          style={{
            borderColor: leadingFranchise
              ? leadingFranchise.primaryColor
              : 'rgba(255,255,255,0.15)',
            boxShadow: leadingFranchise
              ? `0 0 16px ${leadingFranchise.primaryColor}35`
              : undefined,
          }}
        >
          <div className="min-w-0">
            <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/55 block">
              HIGHEST BID
            </span>
            <span className="font-numbers font-black text-xl sm:text-2xl text-[#B8F34A]">
              {currentBid !== null ? formatCrores(currentBid) : '—'}
            </span>
            <span className="font-game text-[11px] text-white/80 block truncate">
              {isPendingBid ? (
                <span
                  data-testid="optimistic-bid-pending"
                  className="text-[#FFC94A] font-bold animate-pulse"
                >
                  Confirming {leadingFranchise?.shortName ?? 'your'} bid...
                </span>
              ) : leadingFranchise ? (
                `${leadingFranchise.shortName}${leadingFranchise.isAi ? ' (AI)' : ''}${leadingFranchise.managerName ? ` • ${leadingFranchise.managerName}` : ''}`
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

        {/* Countdown Timer */}
        <div
          className={`rounded-2xl p-3 border-2 flex flex-col justify-between ${
            isCritical
              ? 'bg-[#FF5D68]/15 border-[#FF5D68]'
              : isUrgent
              ? 'bg-[#FF8138]/15 border-[#FF8138]'
              : 'bg-[#071B35]/95 border-white/15'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/70 flex items-center gap-1">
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
                FINAL {timerSeconds}s • GOING TWICE!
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
              className={`font-numbers font-black text-2xl sm:text-3xl leading-none ${
                isCritical
                  ? 'text-[#FF5D68] animate-pulse'
                  : isUrgent
                  ? 'text-[#FF8138]'
                  : 'text-[#B8F34A]'
              }`}
            >
              {timerSeconds}s
            </span>
            <span className="text-[10px] font-numbers text-white/45">
              / {maxTimerSeconds}s
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-[#101C32] overflow-hidden border border-white/10">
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
        <div className="bg-[#071B35]/95 border border-white/15 rounded-2xl p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/60 flex items-center gap-1">
              NEXT BID
              <ContextualHint
                title="Official Bid Increments"
                text="Bids increase by ₹10 Lakh when current bid is below ₹1 Crore, and by ₹25 Lakh at or above ₹1 Crore."
                align="right"
              />
            </span>
            <span className="font-numbers text-[10px] font-bold text-[#35C5E8]">
              {currentBid === null ? 'OPENING' : `+${formatCrores(activeIncrement)}`}
            </span>
          </div>

          <div className="font-numbers font-black text-xl sm:text-2xl text-[#FFC94A] my-0.5">
            {formatCrores(nextValidBid)}
          </div>

          {userFranchise ? (
            <div className="text-[11px] font-game text-white/70 flex items-center justify-between">
              <span>Your Purse:</span>
              <span
                className={`font-numbers font-black ${
                  canAfford ? 'text-[#B8F34A]' : 'text-[#FF5D68]'
                }`}
              >
                {formatCrores(userFranchise.purse)}
              </span>
            </div>
          ) : (
            <span className="text-[11px] font-game text-white/50">
              Spectator Mode
            </span>
          )}
        </div>
      </div>

      {/* 2. Feedback / Validation / Live Commentary Banner */}
      {latestCommentary && !feedbackBanner && (
        <div className="mb-2.5 px-3.5 py-2 rounded-xl border bg-[#071B35]/90 border-[#35C5E8]/35 text-xs font-game font-bold flex items-center justify-between gap-2 text-[#9CE7FA] min-h-[2rem]">
          <span className="truncate">{latestCommentary}</span>
          {isBiddingWar && (
            <span className="shrink-0 text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#FF5D68]/25 text-[#FF9CA3] border border-[#FF5D68]/50">
              WAR • {activeCompetitors.length} TEAMS
            </span>
          )}
        </div>
      )}
      {feedbackBanner && (
        <div
          role="status"
          className={`mb-3 px-3.5 py-2 rounded-xl border text-xs font-game font-bold flex items-center gap-2 ${
            feedbackBanner.type === 'error'
              ? 'bg-[#FF5D68]/15 border-[#FF5D68]/60 text-[#FF9CA3]'
              : feedbackBanner.type === 'success'
              ? 'bg-[#B8F34A]/15 border-[#B8F34A]/60 text-[#B8F34A]'
              : 'bg-[#35C5E8]/15 border-[#35C5E8]/60 text-[#84E2F7]'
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

      {/* 3. Large Primary Controls: BID AMOUNT + PASS / SKIP */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-8">
          <button
            type="button"
            disabled={!canBid}
            onClick={handleSafePlaceBid}
            onMouseEnter={() => {
              if (canBid) playSound('button-hover');
            }}
            data-testid="desktop-bid-btn"
            className={`arcade-btn touch-manipulation select-none w-full py-3.5 sm:py-4 px-5 text-base sm:text-xl flex items-center justify-center gap-2.5 tracking-wide transition-transform duration-75 ${
              isPendingBid
                ? 'bg-[#FFC94A]/20 text-[#FFC94A] border-2 border-[#FFC94A] shadow-[0_0_20px_rgba(255,201,74,0.3)] cursor-wait'
                : canBid
                ? 'arcade-btn-green active:scale-[0.98]'
                : 'bg-[#101C32] text-white/45 border-white/15 shadow-none cursor-not-allowed active:transform-none'
            }`}
          >
            {isPendingBid ? (
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            ) : !isDemo && !isSinglePlayer && !isConnected ? (
              <WifiOff className="w-5 h-5" />
            ) : (
              <Gavel className="w-5 h-5" />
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
                : `BID ${formatCrores(nextValidBid)}`}
            </span>
          </button>
          {bidDisabledReason && (
            <p className="text-[11px] font-game text-center sm:text-left text-white/60 mt-1.5">
              {bidDisabledReason}
            </p>
          )}
        </div>

        <div className="sm:col-span-4 flex flex-col">
          <div className="flex items-center gap-1.5 w-full">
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
              className={`arcade-btn touch-manipulation select-none w-full py-3.5 sm:py-4 px-4 text-sm sm:text-base flex items-center justify-center gap-2 ${
                canPass
                  ? 'arcade-btn-dark text-white hover:border-[#FF8138]'
                  : 'bg-[#0B1628] text-white/35 border-white/10 shadow-none cursor-not-allowed active:transform-none'
              }`}
            >
              <SkipForward className="w-4 h-4" />
              <span>{hasPassed ? 'PASSED' : 'PASS / SKIP'}</span>
            </button>
          </div>
          <div className="flex items-center justify-center sm:justify-end gap-1 mt-1.5 text-[11px] text-white/55 font-game">
            <span>{hasPassed ? 'Sitting out this lot' : 'Opt out of this player'}</span>
            <ContextualHint
              title="Pass / Skip"
              text="Passing lets you sit out the current player. If all other teams pass, the current leader wins immediately."
              align="right"
            />
          </div>
        </div>
      </div>

      {/* 4. Single-Player Controls (AI turn indicator + Drop Hammer) */}
      {isSinglePlayer && isLotActive && (
        <div className="mt-3.5 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-game font-black uppercase tracking-wider">
            <span className="text-[#35C5E8]">
              {aiPendingFranchise
                ? `${aiPendingFranchise.shortName} AI IS CONSIDERING...`
                : 'AI RIVALS READY • PLACE YOUR BID OR PASS'}
            </span>
            {passedFranchiseIds.length > 0 && (
              <span className="text-white/60">
                • PASSED:{' '}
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
              className="arcade-btn arcade-btn-dark px-3.5 py-1.5 text-xs text-[#B8F34A] border-[#B8F34A]/45 hover:border-[#B8F34A] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              DROP HAMMER NOW
            </button>
          )}
        </div>
      )}

      {/* 4b. Host Lot-Resolved Controls (visible if Sold/Unsold overlay was dismissed) */}
      {!isDemo &&
        isHost &&
        (auctionStatus === 'SOLD' || auctionStatus === 'UNSOLD') &&
        onNextPlayer && (
          <div className="mt-3.5 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-game font-black uppercase tracking-wider text-[#FFC94A]">
              {auctionStatus === 'SOLD'
                ? 'LOT SOLD • READY FOR NEXT PLAYER'
                : 'LOT UNSOLD • ADVANCE OR RE-AUCTION'}
            </span>
            <div className="flex items-center gap-2">
              {auctionStatus === 'UNSOLD' && onReAuction && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onReAuction}
                  className="arcade-btn arcade-btn-orange px-3.5 py-1.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  RE-AUCTION
                </button>
              )}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onNextPlayer}
                className="arcade-btn arcade-btn-cyan px-4 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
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
