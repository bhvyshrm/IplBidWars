'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Globe, Info, Award, Layers, Sparkles } from 'lucide-react';
import type { Player } from '@/lib/types';
import type {
  AuctionFranchiseState,
  LiveAuctionStatus,
} from '@/lib/realtime/auction-types';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { ContextualHint } from '@/components/ui/ContextualHint';
import { formatCrores } from '@/lib/utils';

interface GamePlayerStageProps {
  player: Player | null;
  lotNumber: number;
  totalLots: number;
  setProgress?: {
    setCode: string;
    processedOrActiveInSet: number;
    totalInSet: number;
    remainingInSet: number;
  };
  currentBid: number | null;
  nextValidBid: number;
  leadingFranchise?: AuctionFranchiseState;
  auctionStatus: LiveAuctionStatus;
  hammerStage?: 0 | 1 | 2 | 3;
  activeCompetitors?: AuctionFranchiseState[];
  isBiddingWar?: boolean;
  latestCommentary?: string | null;
  onOpenProfile: () => void;
  onOpenSets?: () => void;
  isLoading?: boolean;
}

export function GamePlayerStage({
  player,
  lotNumber,
  totalLots,
  setProgress,
  currentBid,
  nextValidBid,
  leadingFranchise,
  auctionStatus,
  hammerStage = 0,
  activeCompetitors = [],
  isBiddingWar = false,
  latestCommentary = null,
  onOpenProfile,
  onOpenSets,
  isLoading = false,
}: GamePlayerStageProps) {
  const [flashKey, setFlashKey] = useState(0);
  const [teamFlashKey, setTeamFlashKey] = useState(0);
  const [showRevealBadge, setShowRevealBadge] = useState(false);
  const prevPlayerIdRef = useRef<string | null>(null);
  const prevBidderRef = useRef<string | null>(null);

  useEffect(() => {
    if (currentBid !== null) {
      setFlashKey((prev) => prev + 1);
      setTeamFlashKey((prev) => prev + 1);
    }
  }, [currentBid]);

  const leadingId = leadingFranchise?.id ?? null;

  useEffect(() => {
    if (leadingId && prevBidderRef.current !== leadingId) {
      setTeamFlashKey((prev) => prev + 1);
    }
    prevBidderRef.current = leadingId;
  }, [leadingId]);

  const playerId = player?.id ?? null;

  useEffect(() => {
    if (playerId && prevPlayerIdRef.current && prevPlayerIdRef.current !== playerId) {
      setShowRevealBadge(true);
      const timer = setTimeout(() => setShowRevealBadge(false), 1400);
      prevPlayerIdRef.current = playerId;
      return () => clearTimeout(timer);
    }
    if (playerId) {
      prevPlayerIdRef.current = playerId;
    }
  }, [playerId]);

  // Loading state
  if (isLoading) {
    return (
      <section
        aria-label="Current Player on the Block"
        className="relative w-full overflow-hidden rounded-3xl border-2 border-[#35C5E8]/45 bg-gradient-to-b from-[#0D213D]/95 via-[#08172D]/95 to-[#050F1F] shadow-[0_16px_45px_rgba(0,0,0,0.75)] p-3.5 sm:p-5"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[460px] h-56 bg-[#35C5E8]/12 blur-[80px] rounded-full pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center justify-center py-16">
          <div className="w-12 h-12 border-3 border-[#35C5E8]/40 border-t-[#35C5E8] rounded-full animate-spin" />
          <p className="mt-4 font-game font-bold text-white/60 uppercase tracking-wider text-sm">LOADING PLAYER...</p>
        </div>
      </section>
    );
  }

  // Missing player state
  if (!player) {
    return (
      <section
        aria-label="Current Player on the Block"
        className="relative w-full overflow-hidden rounded-3xl border-2 border-[#FF5D68]/45 bg-gradient-to-b from-[#0D213D]/95 via-[#08172D]/95 to-[#050F1F] shadow-[0_16px_45px_rgba(0,0,0,0.75)] p-3.5 sm:p-5"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[460px] h-56 bg-[#FF5D68]/12 blur-[80px] rounded-full pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center justify-center py-16">
          <svg className="w-12 h-12 text-[#FF5D68]/80 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <p className="font-game font-black text-white/60 uppercase tracking-wider text-sm">NO PLAYER AVAILABLE</p>
          <p className="mt-1 text-xs text-white/40 text-center max-w-xs">Waiting for auction state...</p>
        </div>
      </section>
    );
  }

  const statusChip =
    auctionStatus === 'SOLD'
      ? { label: 'SOLD', cls: 'bg-[#B8F34A] text-[#071B35]' }
      : auctionStatus === 'UNSOLD'
      ? { label: 'UNSOLD', cls: 'bg-[#FF5D68] text-white' }
      : auctionStatus === 'PAUSED'
      ? { label: 'PAUSED', cls: 'bg-[#FFC94A] text-[#071B35]' }
      : auctionStatus === 'SET_COMPLETED'
      ? { label: 'SET COMPLETED', cls: 'bg-[#FFC94A] text-[#071B35]' }
      : auctionStatus === 'COMPLETED'
      ? { label: 'COMPLETED', cls: 'bg-[#35C5E8] text-[#071B35]' }
      : {
          label: 'ON THE BLOCK',
          cls: 'bg-[#B8F34A]/20 text-[#B8F34A] border border-[#B8F34A]/50',
        };

  const setDisplay = player.setCode
    ? `Set ${player.setCode}${player.setCategory ? ` — ${player.setCategory}` : ''}`
    : player.marqueeTier || 'Auction Pool';

  return (
    <section
      aria-label="Current Player on the Block"
      className="relative w-full overflow-hidden rounded-3xl border border-[#35C5E8]/35 bg-gradient-to-b from-[#0D213D]/95 via-[#08172D]/95 to-[#050F1F] shadow-[0_16px_45px_rgba(0,0,0,0.65)] p-4 sm:p-5"
    >
      {/* Subtle Stadium Spotlight Glow */}
      <div
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[480px] h-56 blur-[85px] rounded-full pointer-events-none transition-colors duration-300"
        style={{
          backgroundColor:
            currentBid !== null && leadingFranchise
              ? `${leadingFranchise.primaryColor}24`
              : 'rgba(53,197,232,0.12)',
        }}
      />
      {teamFlashKey > 0 && leadingFranchise && currentBid !== null && (
        <div
          key={`stage-flash-${teamFlashKey}`}
          aria-hidden="true"
          className="absolute inset-0 rounded-3xl border-2 pointer-events-none animate-team-flash"
          style={{
            borderColor: leadingFranchise.primaryColor,
            boxShadow: `inset 0 0 42px ${leadingFranchise.primaryColor}45`,
          }}
        />
      )}

      {/* Top Meta Row — clean & uncluttered */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 pb-3.5 mb-4 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-numbers font-black text-xs uppercase px-2.5 py-1 rounded-lg bg-[#071B35] border border-white/12 text-[#35C5E8]">
            LOT {lotNumber} OF {totalLots}
          </span>
          <button
            type="button"
            onClick={onOpenSets}
            disabled={!onOpenSets}
            title={setDisplay}
            className="inline-flex items-center gap-1.5 font-game font-bold text-xs uppercase px-2.5 py-1 rounded-lg bg-white/6 hover:bg-[#35C5E8]/20 hover:text-[#35C5E8] text-white/85 transition-colors cursor-pointer disabled:cursor-default"
          >
            <Layers className="w-3.5 h-3.5 text-[#35C5E8]" />
            <span>
              {setProgress
                ? `${setProgress.setCode === 'MQ' ? 'MARQUEE' : `SET ${setProgress.setCode}`} • ${setProgress.processedOrActiveInSet}/${setProgress.totalInSet}`
                : setDisplay}
            </span>
          </button>
          <span
            className={`font-game font-black text-[11px] uppercase px-2.5 py-1 rounded-lg ${statusChip.cls}`}
          >
            {statusChip.label}
          </span>
          {player.auctionTier === 'MARQUEE' && (
            <span className="inline-flex items-center gap-1 font-game font-black text-[10px] uppercase px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#FFC94A] to-[#FF8138] text-[#071B35] shadow-sm">
              MARQUEE
            </span>
          )}
          {isBiddingWar && (
            <span className="font-game font-black text-[10px] uppercase px-2.5 py-1 rounded-lg bg-[#FF5D68]/25 border border-[#FF5D68]/55 text-[#FF9CA3] animate-pulse">
              BIDDING WAR • {activeCompetitors.length} TEAMS
            </span>
          )}
          {hammerStage === 2 && auctionStatus === 'ACTIVE' && (
            <span className="font-game font-black text-[10px] uppercase px-2.5 py-1 rounded-lg bg-[#FF5D68] text-white animate-pulse">
              FINAL CALL!
            </span>
          )}
          {showRevealBadge && (
            <span className="inline-flex items-center gap-1 font-game font-black text-[10px] uppercase px-2.5 py-1 rounded-lg bg-[#FFC94A] text-[#071B35] animate-pulse">
              <Sparkles className="w-3 h-3" />
              NEXT LOT
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          className="arcade-btn arcade-btn-dark px-3.5 py-1.5 text-xs flex items-center gap-1.5 border-[#35C5E8]/40 hover:border-[#35C5E8] text-[#35C5E8]"
        >
          <Info className="w-3.5 h-3.5" />
          <span>PLAYER INFO</span>
        </button>
      </div>

      {/* Main Player Hero Content */}
      <div
        key={player.id}
        className="relative z-10 flex flex-col md:flex-row items-center md:items-stretch gap-5 sm:gap-6 animate-lot-enter"
      >
        {/* Left: Cartoon Portrait Card */}
        <div
          className="relative w-32 h-36 sm:w-40 sm:h-44 lg:w-44 lg:h-48 rounded-2xl border-2 border-[#35C5E8]/50 shadow-[0_0_25px_rgba(53,197,232,0.2)] flex items-center justify-center shrink-0 overflow-hidden animate-avatar-pop"
          style={{
            background: `linear-gradient(180deg, ${player.accentColor || '#35C5E8'}35 0%, #071B35 100%)`,
          }}
        >
          <CartoonPlayerArt
            name={player.name}
            role={player.role}
            playerCode={player.playerCode}
            playerTier={player.playerTier}
            cappedStatus={player.cappedStatus}
            avatarConfig={player.avatarConfig}
            profileImageUrl={player.profileImageUrl}
            accentColor={player.accentColor}
            size="hero"
            isOverseas={player.isOverseas}
          />
          <div className="absolute bottom-2 inset-x-2 flex justify-center">
            <span className="font-game font-black text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-[#071B35]/95 border border-white/20 text-[#B8F34A]">
              {player.role}
            </span>
          </div>
        </div>

        {/* Center: Player Identity & Core Auction Stats */}
        <div className="flex-1 min-w-0 flex flex-col justify-between text-center md:text-left w-full gap-3">
          <div>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-2">
              <span className="font-game font-black text-xs uppercase text-[#35C5E8] tracking-wide">
                {player.nationality}
              </span>
              {player.isOverseas && (
                <span className="inline-flex items-center gap-1 text-[10px] font-game font-bold uppercase px-2 py-0.5 rounded-md bg-[#FFC94A]/12 text-[#FFC94A] border border-[#FFC94A]/30">
                  <Globe className="w-3 h-3" /> Overseas
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-game font-bold uppercase px-2 py-0.5 rounded-md border ${
                  player.cappedStatus === 'Uncapped'
                    ? 'bg-[#35C5E8]/12 text-[#35C5E8] border-[#35C5E8]/30'
                    : 'bg-[#B8F34A]/12 text-[#B8F34A] border-[#B8F34A]/30'
                }`}
              >
                <Award className="w-3 h-3" />
                {player.cappedStatus || 'Capped'}
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl text-white font-bold uppercase tracking-wide leading-[0.95] drop-shadow">
              {player.name}
            </h1>

            {/* Focused Core Stats Row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4 text-left">
              <div className="bg-[#071B35]/75 border border-white/10 rounded-xl px-3 py-2">
                <span className="font-game text-[10px] text-white/50 uppercase block">
                  Role
                </span>
                <span className="font-game font-black text-xs sm:text-sm text-white block mt-0.5">
                  {player.role}
                </span>
              </div>
              <div className="bg-[#071B35]/75 border border-white/10 rounded-xl px-3 py-2">
                <span className="font-game text-[10px] text-white/50 uppercase block">
                  Batting
                </span>
                <span className="font-game font-bold text-xs sm:text-sm text-white/95 truncate block mt-0.5">
                  {player.battingStyle}
                </span>
              </div>
              <div className="bg-[#071B35]/75 border border-white/10 rounded-xl px-3 py-2 col-span-2 sm:col-span-1">
                <span className="font-game text-[10px] text-white/50 uppercase block">
                  {player.bowlingStyle && player.bowlingStyle !== 'None' ? 'Bowling' : 'Tier'}
                </span>
                <span className="font-game font-bold text-xs sm:text-sm text-white/95 truncate block mt-0.5">
                  {player.bowlingStyle && player.bowlingStyle !== 'None'
                    ? player.bowlingStyle
                    : player.playerTier || 'Standard'}
                </span>
              </div>
            </div>
          </div>

          {(activeCompetitors.length > 0 || latestCommentary || player.pricingReason) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-game pt-1">
              <span className="text-white/65 truncate">
                {latestCommentary ? (
                  <span className="text-[#9CE7FA] font-bold">{latestCommentary}</span>
                ) : (
                  player.pricingReason
                )}
              </span>
              {activeCompetitors.length > 0 && (
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <span className="text-[10px] uppercase text-white/45 font-bold">Rivals:</span>
                  {activeCompetitors.map((comp) => (
                    <span
                      key={comp.id}
                      className="px-2 py-0.5 rounded text-[10px] font-black uppercase border"
                      style={{
                        backgroundColor: `${comp.primaryColor}20`,
                        borderColor: `${comp.primaryColor}65`,
                        color: '#FFFFFF',
                      }}
                    >
                      {comp.shortName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Dominant Current Bid + Base Price */}
        <div className="w-full md:w-60 shrink-0 flex flex-col gap-2.5">
          {/* Current Bid & Highest Bidder */}
          <div
            className={`relative flex-1 rounded-2xl p-4 border-2 flex flex-col justify-center items-center text-center transition-colors min-h-[124px] overflow-hidden ${
              currentBid !== null
                ? 'bg-gradient-to-b from-[#0E2647] to-[#071B35]'
                : 'bg-[#071B35]/85 border-white/12'
            }`}
            style={
              currentBid !== null && leadingFranchise
                ? {
                    borderColor: leadingFranchise.primaryColor,
                    boxShadow: `0 0 24px ${leadingFranchise.primaryColor}40`,
                  }
                : undefined
            }
          >
            {teamFlashKey > 0 && leadingFranchise && currentBid !== null && (
              <div
                key={`bid-card-flash-${teamFlashKey}`}
                aria-hidden="true"
                className="absolute inset-0 rounded-2xl border-2 pointer-events-none animate-team-flash"
                style={{
                  borderColor: leadingFranchise.primaryColor,
                  background: `radial-gradient(circle at center, ${leadingFranchise.primaryColor}38 0%, transparent 72%)`,
                }}
              />
            )}
            <span className="relative z-10 font-game font-black text-[11px] uppercase tracking-wider text-[#B8F34A] mb-1">
              {currentBid !== null ? 'CURRENT BID' : 'OPENING BID'}
            </span>
            <span
              key={flashKey}
              className={`relative z-10 font-numbers font-black leading-none inline-block ${
                currentBid !== null
                  ? 'text-3xl sm:text-4xl text-[#B8F34A] animate-bid-pop'
                  : 'text-2xl text-white/75'
              }`}
            >
              {currentBid !== null ? formatCrores(currentBid) : formatCrores(player.basePrice)}
            </span>
            {leadingFranchise ? (
              <div className="mt-2.5 flex items-center gap-2 max-w-full">
                <FranchiseBadge
                  shortName={leadingFranchise.shortName}
                  primaryColor={leadingFranchise.primaryColor}
                  secondaryColor={leadingFranchise.secondaryColor}
                  textColor={leadingFranchise.textColor}
                  size="sm"
                />
                <div className="text-left min-w-0">
                  <span className="font-game font-black text-xs text-white truncate max-w-[130px] block leading-tight">
                    {leadingFranchise.shortName}
                  </span>
                  {leadingFranchise.managerName && (
                    <span className="font-game text-[10px] text-white/65 truncate max-w-[130px] block leading-tight">
                      {leadingFranchise.managerName}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <span className="mt-2 font-game text-xs text-white/50">
                No bids yet
              </span>
            )}
          </div>

          {/* Base Price Row */}
          <div className="bg-[#071B35]/80 border border-white/10 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/55">
                BASE PRICE
              </span>
              <ContextualHint
                title="Base Price"
                text="Minimum opening price for this player. The first bid opens at this exact amount."
                align="right"
              />
            </div>
            <span className="font-numbers font-black text-base text-[#FFC94A]">
              {formatCrores(player.basePrice)}
            </span>
          </div>
          <span className="sr-only">Next bid {formatCrores(nextValidBid)}</span>
        </div>
      </div>
    </section>
  );
}
