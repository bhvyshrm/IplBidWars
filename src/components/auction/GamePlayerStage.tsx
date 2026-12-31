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
  const [showRevealBadge, setShowRevealBadge] = useState(false);
  const prevPlayerIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (currentBid !== null) {
      setFlashKey((prev) => prev + 1);
    }
  }, [currentBid]);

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
      className="relative w-full overflow-hidden rounded-3xl border-2 border-[#35C5E8]/45 bg-gradient-to-b from-[#0D213D]/95 via-[#08172D]/95 to-[#050F1F] shadow-[0_16px_45px_rgba(0,0,0,0.75)] p-3.5 sm:p-5"
    >
      {/* Subtle Stadium Spotlight Glow */}
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[460px] h-56 bg-[#35C5E8]/12 blur-[80px] rounded-full pointer-events-none" />

      {/* Top Meta Row */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="font-numbers font-black text-[11px] uppercase px-2 py-0.5 rounded-lg bg-[#071B35] border border-white/15 text-[#35C5E8]">
            LOT {lotNumber} OF {totalLots}
          </span>
          {player.playerCode && (
            <span className="font-numbers font-bold text-[11px] uppercase px-2 py-0.5 rounded-lg bg-[#071B35] border border-[#FFC94A]/35 text-[#FFC94A]">
              {player.playerCode}
            </span>
          )}
          <button
            type="button"
            onClick={onOpenSets}
            disabled={!onOpenSets}
            title="View Set Overview & Preview"
            className="inline-flex items-center gap-1 font-game font-bold text-[11px] uppercase px-2 py-0.5 rounded-lg bg-white/8 hover:bg-[#35C5E8]/20 hover:text-[#35C5E8] text-white/85 transition-colors cursor-pointer disabled:cursor-default"
          >
            <Layers className="w-3 h-3 text-[#35C5E8]" />
            {setDisplay}
          </button>
          <span
            className={`font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-lg ${statusChip.cls}`}
          >
            {statusChip.label}
          </span>
          {setProgress && (
            <span className="font-numbers font-bold text-[10px] uppercase px-2 py-0.5 rounded-lg bg-[#071B35] border border-[#35C5E8]/35 text-[#35C5E8]">
              {setProgress.setCode === 'MQ' ? 'MARQUEE ROUND' : `Set ${setProgress.setCode}`}: {setProgress.processedOrActiveInSet}/{setProgress.totalInSet} • {setProgress.remainingInSet} Left
            </span>
          )}
          {player.auctionTier === 'MARQUEE' && (
            <span className="inline-flex items-center gap-1 font-game font-black text-[10px] uppercase px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-[#FFC94A] to-[#FF8138] text-[#071B35] shadow-md">
              ELITE / MARQUEE
            </span>
          )}
          {isBiddingWar && (
            <span className="font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-lg bg-[#FF5D68]/25 border border-[#FF5D68]/60 text-[#FF9CA3] animate-pulse">
              BIDDING WAR • {activeCompetitors.length} TEAMS
            </span>
          )}
          {hammerStage === 2 && auctionStatus === 'ACTIVE' && (
            <span className="font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-lg bg-[#FF5D68] text-white animate-pulse">
              FINAL CALL!
            </span>
          )}
          {showRevealBadge && (
            <span className="inline-flex items-center gap-1 font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-lg bg-[#FFC94A] text-[#071B35] animate-pulse">
              <Sparkles className="w-3 h-3" />
              NEXT LOT
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5 border-[#35C5E8]/50 hover:border-[#35C5E8] text-[#35C5E8]"
        >
          <Info className="w-3.5 h-3.5" />
          <span>PLAYER INFO</span>
        </button>
      </div>

      {/* Main Player Hero Content */}
      <div
        key={player.id}
        className="relative z-10 flex flex-col md:flex-row items-center md:items-stretch gap-4 sm:gap-5 animate-player-reveal"
      >
        {/* Left: Cartoon Portrait Card */}
        <div
          className="relative w-36 h-40 sm:w-44 sm:h-48 rounded-2xl border-2 border-[#35C5E8]/60 shadow-[0_0_25px_rgba(53,197,232,0.25)] flex items-center justify-center shrink-0 overflow-hidden animate-avatar-pop"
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
          <div className="absolute bottom-1.5 inset-x-1.5 flex justify-center">
            <span className="font-game font-black text-[9px] sm:text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-[#071B35]/95 border border-white/25 text-[#B8F34A]">
              {player.role}
            </span>
          </div>
        </div>

        {/* Center: Player Identity, Set & Attributes */}
        <div className="flex-1 min-w-0 flex flex-col justify-between text-center md:text-left w-full">
          <div>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5 mb-1.5">
              <span className="font-game font-black text-xs uppercase text-[#35C5E8]">
                {player.nationality}
              </span>
              {player.isOverseas && (
                <span className="inline-flex items-center gap-1 text-[10px] font-game font-bold uppercase px-1.5 py-0.5 rounded bg-[#FFC94A]/15 text-[#FFC94A] border border-[#FFC94A]/35">
                  <Globe className="w-2.5 h-2.5" /> Overseas
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-game font-black uppercase px-2 py-0.5 rounded border ${
                  player.cappedStatus === 'Uncapped'
                    ? 'bg-[#35C5E8]/15 text-[#35C5E8] border-[#35C5E8]/35'
                    : 'bg-[#B8F34A]/15 text-[#B8F34A] border-[#B8F34A]/35'
                }`}
              >
                <Award className="w-2.5 h-2.5" />
                {player.cappedStatus || 'Capped'}
              </span>
              {player.playerTier && (
                <span className="text-[10px] font-game font-bold uppercase px-2 py-0.5 rounded bg-white/10 text-white/80">
                  {player.playerTier} Tier
                </span>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-5xl text-white font-bold uppercase tracking-wide leading-none drop-shadow">
              {player.name}
            </h1>

            {/* Attribute Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 text-left">
              <div className="bg-[#071B35]/90 border border-white/12 rounded-xl px-2.5 py-1.5">
                <span className="font-game text-[9px] text-white/50 uppercase block">
                  Primary Role
                </span>
                <span className="font-game font-black text-xs text-white">
                  {player.role}
                </span>
              </div>
              <div className="bg-[#071B35]/90 border border-white/12 rounded-xl px-2.5 py-1.5">
                <span className="font-game text-[9px] text-white/50 uppercase block">
                  Batting Style
                </span>
                <span className="font-game font-black text-xs text-white truncate block">
                  {player.battingStyle}
                </span>
              </div>
              <div className="bg-[#071B35]/90 border border-white/12 rounded-xl px-2.5 py-1.5 col-span-2 sm:col-span-1">
                <span className="font-game text-[9px] text-white/50 uppercase block">
                  Bowling Style
                </span>
                <span className="font-game font-black text-xs text-white truncate block">
                  {player.bowlingStyle || 'None'}
                </span>
              </div>
            </div>
          </div>

          {player.pricingReason && (
            <div className="mt-2.5 px-3 py-1.5 rounded-xl bg-[#071B35]/70 border border-white/10 text-[11px] font-game text-white/70 flex items-center justify-between gap-2">
              <span className="truncate">{player.pricingReason}</span>
              {player.priceTier && (
                <span className="shrink-0 text-[10px] font-black uppercase text-[#FFC94A]">
                  {player.priceTier}
                </span>
              )}
            </div>
          )}
          {(activeCompetitors.length > 0 || latestCommentary) && (
            <div className="mt-2 px-3 py-1.5 rounded-xl bg-[#071B35]/85 border border-[#35C5E8]/30 flex flex-wrap items-center justify-between gap-2 text-[11px] font-game">
              {latestCommentary && (
                <span className="text-[#9CE7FA] font-bold truncate">
                  {latestCommentary}
                </span>
              )}
              {activeCompetitors.length > 0 && (
                <div className="flex items-center gap-1 shrink-0 flex-wrap">
                  <span className="text-[9px] uppercase text-white/50 font-black">IN RACE:</span>
                  {activeCompetitors.map((comp) => (
                    <span
                      key={comp.id}
                      className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase border"
                      style={{
                        backgroundColor: `${comp.primaryColor}25`,
                        borderColor: `${comp.primaryColor}70`,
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

        {/* Right: Base Price, Current Bid & Next Valid Bid Summary */}
        <div className="w-full md:w-56 shrink-0 flex flex-col gap-2">
          <div className="grid grid-cols-2 md:grid-cols-1 gap-2">
            {/* Base Price */}
            <div className="bg-[#071B35]/90 border border-white/15 rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/60">
                  BASE PRICE
                </span>
                <ContextualHint
                  title="Base Price"
                  text="Minimum opening price for this player. The first bid opens at this exact amount."
                  align="right"
                />
              </div>
              <span className="font-numbers font-black text-base sm:text-lg text-[#FFC94A]">
                {formatCrores(player.basePrice)}
              </span>
            </div>

            {/* Next Valid Bid */}
            <div className="bg-[#071B35]/90 border border-[#35C5E8]/35 rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
              <span className="font-game font-bold text-[10px] uppercase tracking-wider text-[#35C5E8]">
                NEXT BID
              </span>
              <span className="font-numbers font-black text-base sm:text-lg text-white">
                {formatCrores(nextValidBid)}
              </span>
            </div>
          </div>

          {/* Current Bid & Highest Bidder */}
          <div
            className={`flex-1 rounded-2xl p-3 border-2 flex flex-col justify-center items-center text-center transition-colors ${
              currentBid !== null
                ? 'bg-gradient-to-b from-[#0E2647] to-[#071B35]'
                : 'bg-[#071B35]/90 border-white/15'
            }`}
            style={
              currentBid !== null && leadingFranchise
                ? {
                    borderColor: leadingFranchise.primaryColor,
                    boxShadow: `0 0 22px ${leadingFranchise.primaryColor}45`,
                  }
                : undefined
            }
          >
            <span className="font-game font-black text-[10px] uppercase tracking-wider text-[#B8F34A] mb-0.5">
              {currentBid !== null ? 'CURRENT BID' : 'AWAITING OPENING BID'}
            </span>
            <span
              key={flashKey}
              className={`font-numbers font-black text-2xl sm:text-3xl leading-none ${
                currentBid !== null
                  ? 'text-[#B8F34A] animate-bid-flash'
                  : 'text-white/45 text-lg sm:text-xl'
              }`}
            >
              {currentBid !== null ? formatCrores(currentBid) : 'No Bids Yet'}
            </span>
            {leadingFranchise && (
              <div className="mt-1.5 flex items-center gap-1.5 max-w-full">
                <FranchiseBadge
                  shortName={leadingFranchise.shortName}
                  primaryColor={leadingFranchise.primaryColor}
                  secondaryColor={leadingFranchise.secondaryColor}
                  textColor={leadingFranchise.textColor}
                  size="xs"
                />
                <div className="text-left min-w-0">
                  <span className="font-game font-black text-[11px] text-white truncate max-w-[125px] block leading-tight">
                    {leadingFranchise.shortName} • {leadingFranchise.name}
                  </span>
                  {leadingFranchise.managerName && (
                    <span className="font-game text-[9px] text-white/65 truncate max-w-[125px] block leading-tight">
                      {leadingFranchise.managerName}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
