'use client';

import React, { useState, useEffect } from 'react';
import { Globe, Info, Shield } from 'lucide-react';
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
  player: Player;
  lotNumber: number;
  totalLots: number;
  currentBid: number | null;
  leadingFranchise?: AuctionFranchiseState;
  auctionStatus: LiveAuctionStatus;
  onOpenProfile: () => void;
}

export function GamePlayerStage({
  player,
  lotNumber,
  totalLots,
  currentBid,
  leadingFranchise,
  auctionStatus,
  onOpenProfile,
}: GamePlayerStageProps) {
  const [flashKey, setFlashKey] = useState(0);

  useEffect(() => {
    if (currentBid !== null) {
      setFlashKey((prev) => prev + 1);
    }
  }, [currentBid]);

  // Build concise verified stats chips strictly from existing fields
  const stats = player.stats;
  const statChips: { label: string; value: string; accent?: string }[] = [];
  if (stats?.matches !== undefined) {
    statChips.push({ label: 'MATCHES', value: String(stats.matches) });
  }
  if (stats?.runs !== undefined) {
    statChips.push({
      label: 'RUNS',
      value: String(stats.runs),
      accent: 'text-white',
    });
  }
  if (stats?.strikeRate !== undefined) {
    statChips.push({
      label: 'SR',
      value: String(stats.strikeRate),
      accent: 'text-[#FFC94A]',
    });
  }
  if (stats?.average !== undefined && stats?.runs !== undefined) {
    statChips.push({
      label: 'AVG',
      value: String(stats.average),
    });
  }
  if (stats?.wickets !== undefined) {
    statChips.push({
      label: 'WKTS',
      value: String(stats.wickets),
      accent: 'text-[#35C5E8]',
    });
  }
  if (stats?.economy !== undefined) {
    statChips.push({
      label: 'ECON',
      value: String(stats.economy),
      accent: 'text-[#B8F34A]',
    });
  }
  if (stats?.bestFigures !== undefined && statChips.length < 5) {
    statChips.push({
      label: 'BEST',
      value: stats.bestFigures,
    });
  }

  const statusChip =
    auctionStatus === 'SOLD'
      ? { label: 'SOLD', cls: 'bg-[#B8F34A] text-[#071B35]' }
      : auctionStatus === 'UNSOLD'
      ? { label: 'UNSOLD', cls: 'bg-[#FF5D68] text-white' }
      : auctionStatus === 'PAUSED'
      ? { label: 'PAUSED', cls: 'bg-[#FFC94A] text-[#071B35]' }
      : auctionStatus === 'COMPLETED'
      ? { label: 'COMPLETED', cls: 'bg-[#35C5E8] text-[#071B35]' }
      : { label: 'ON THE BLOCK', cls: 'bg-[#B8F34A]/20 text-[#B8F34A] border border-[#B8F34A]/50' };

  return (
    <section
      aria-label="Current Player on the Block"
      className="relative w-full overflow-hidden rounded-3xl border-2 border-[#35C5E8]/40 bg-gradient-to-b from-[#0D213D]/95 via-[#08172D]/95 to-[#050F1F] shadow-[0_16px_45px_rgba(0,0,0,0.75)] p-3.5 sm:p-5"
    >
      {/* Subtle Stadium Spotlight Glow */}
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[460px] h-56 bg-[#35C5E8]/12 blur-[80px] rounded-full pointer-events-none" />

      {/* Top Meta Row */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="font-numbers font-black text-[11px] uppercase px-2 py-0.5 rounded-lg bg-[#071B35] border border-white/15 text-[#35C5E8]">
            PLAYER {lotNumber} OF {totalLots}
          </span>
          {player.marqueeTier && (
            <span className="font-game font-bold text-[11px] uppercase px-2 py-0.5 rounded-lg bg-white/8 text-white/80">
              {player.marqueeTier}
            </span>
          )}
          <span
            className={`font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-lg ${statusChip.cls}`}
          >
            {statusChip.label}
          </span>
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
        className="relative z-10 flex flex-col md:flex-row items-center md:items-stretch gap-4 sm:gap-5 animate-player-enter"
      >
        {/* Left: Cartoon Portrait Card */}
        <div
          className="relative w-32 h-36 sm:w-40 sm:h-44 rounded-2xl border-2 border-[#35C5E8]/60 shadow-[0_0_25px_rgba(53,197,232,0.25)] flex items-center justify-center shrink-0 overflow-hidden"
          style={{
            background: `linear-gradient(180deg, ${player.accentColor || '#35C5E8'}35 0%, #071B35 100%)`,
          }}
        >
          <CartoonPlayerArt
            name={player.name}
            role={player.role}
            accentColor={player.accentColor}
            size="lg"
            isOverseas={player.isOverseas}
          />
          <div className="absolute bottom-1.5 inset-x-1.5 flex justify-center">
            <span className="font-game font-black text-[9px] sm:text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#071B35]/90 border border-white/20 text-[#B8F34A]">
              {player.role}
            </span>
          </div>
        </div>

        {/* Center: Player Identity, Bio & Verified Stats */}
        <div className="flex-1 min-w-0 flex flex-col justify-between text-center md:text-left w-full">
          <div>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-1">
              <span className="font-game font-black text-xs uppercase text-[#35C5E8]">
                {player.nationality}
              </span>
              {player.isOverseas && (
                <span className="inline-flex items-center gap-1 text-[10px] font-game font-bold uppercase px-1.5 py-0.5 rounded bg-[#35C5E8]/15 text-[#35C5E8] border border-[#35C5E8]/35">
                  <Globe className="w-2.5 h-2.5" /> Overseas
                </span>
              )}
              {player.age && (
                <span className="text-xs font-game text-white/65">
                  • Age {player.age}
                </span>
              )}
              {player.previousFranchise && (
                <span className="inline-flex items-center gap-1 text-xs font-game text-white/75">
                  • <Shield className="w-3 h-3 text-[#FF8138]" /> Prev: {player.previousFranchise}
                </span>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-5xl text-white font-bold uppercase tracking-wide leading-none drop-shadow">
              {player.name}
            </h1>
            <p className="text-xs sm:text-sm text-white/75 font-medium mt-1">
              {player.subRole}
            </p>

            {/* Batting / Bowling Styles */}
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1 mt-2 text-xs text-white/80">
              <span>
                <span className="text-white/50">Bat:</span>{' '}
                <strong className="font-semibold">{player.battingStyle}</strong>
              </span>
              {player.bowlingStyle && (
                <span>
                  <span className="text-white/50">Bowl:</span>{' '}
                  <strong className="font-semibold">{player.bowlingStyle}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Verified Career Stats Strip */}
          {statChips.length > 0 ? (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 sm:gap-2 mt-3">
              {statChips.slice(0, 5).map((stat) => (
                <div
                  key={stat.label}
                  className="bg-[#071B35]/90 border border-white/12 rounded-xl px-2 py-1.5 text-center"
                >
                  <span className="font-game text-[9px] text-white/50 uppercase block">
                    {stat.label}
                  </span>
                  <span
                    className={`font-numbers font-black text-sm sm:text-base ${
                      stat.accent || 'text-white'
                    }`}
                  >
                    {stat.value}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-3 px-3 py-2 rounded-xl bg-[#071B35]/70 border border-white/10 text-[11px] font-game text-white/55">
              Verified career statistics not yet recorded for this player.
            </div>
          )}
        </div>

        {/* Right: Base Price & Current Highest Bid Summary */}
        <div className="w-full md:w-52 shrink-0 flex flex-row md:flex-col gap-2.5">
          {/* Base Price */}
          <div className="flex-1 bg-[#071B35]/90 border border-white/15 rounded-2xl p-3 flex flex-col justify-center items-center text-center">
            <div className="flex items-center gap-1 mb-0.5">
              <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/60">
                BASE PRICE
              </span>
              <ContextualHint
                title="Base Price"
                text="Minimum opening price for this player. The first bid starts at this exact amount."
                align="right"
              />
            </div>
            <span className="font-numbers font-black text-xl sm:text-2xl text-[#FFC94A]">
              {formatCrores(player.basePrice)}
            </span>
          </div>

          {/* Current Bid */}
          <div
            className={`flex-1 rounded-2xl p-3 border-2 flex flex-col justify-center items-center text-center transition-colors ${
              currentBid !== null
                ? 'bg-gradient-to-b from-[#133827] to-[#071B35] border-[#B8F34A] shadow-[0_0_20px_rgba(184,243,74,0.25)]'
                : 'bg-[#071B35]/90 border-white/15'
            }`}
          >
            <span className="font-game font-black text-[10px] uppercase tracking-wider text-[#B8F34A] mb-0.5">
              {currentBid !== null ? 'CURRENT BID' : 'AWAITING BID'}
            </span>
            <span
              key={flashKey}
              className={`font-numbers font-black text-xl sm:text-2xl ${
                currentBid !== null
                  ? 'text-[#B8F34A] animate-bid-flash'
                  : 'text-white/45'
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
                  size="xs"
                />
                <span className="font-game font-black text-[11px] text-white truncate max-w-[110px]">
                  {leadingFranchise.shortName}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
