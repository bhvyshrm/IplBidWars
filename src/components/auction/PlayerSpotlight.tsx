'use client';

import React from 'react';
import Image from 'next/image';
import { Player } from '@/lib/types';
import { formatCrores, cn } from '@/lib/utils';
import { RoleBadge, OverseasBadge, StatusBadge } from '@/components/ui/Badge';
import { Activity, Shield } from 'lucide-react';

interface PlayerSpotlightProps {
  player: Player;
  currentBid?: number;
  leadingFranchiseName?: string;
  leadingFranchiseColor?: string;
  compactLandscape?: boolean;
}

export function PlayerSpotlight({
  player,
  currentBid,
  leadingFranchiseName,
  leadingFranchiseColor,
  compactLandscape = false,
}: PlayerSpotlightProps) {
  return (
    <div
      className={cn(
        'bg-[#141821] border border-[#242D3D] rounded-3xl overflow-hidden transition-all duration-300 relative shadow-xl',
        compactLandscape ? 'p-3' : 'p-5 sm:p-6'
      )}
    >
      {/* Background stadium floodlight atmosphere glow */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-[#C7F36B]/10 via-transparent to-transparent pointer-events-none rounded-full blur-3xl -mr-20 -mt-20" />

      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 relative z-10">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#929BAA] bg-[#090B10] px-2.5 py-1 rounded-lg border border-[#242D3D]">
            {player.marqueeTier}
          </span>
          <RoleBadge role={player.role} size={compactLandscape ? 'xs' : 'sm'} />
          {player.isOverseas && <OverseasBadge size={compactLandscape ? 'xs' : 'sm'} />}
        </div>
        <StatusBadge status={player.status} />
      </div>

      {/* Player Main Bio & Portrait Grid */}
      <div className={cn('relative z-10 flex flex-col sm:flex-row items-start gap-4', compactLandscape ? 'mb-2' : 'mb-5')}>
        {/* Player Portrait */}
        <div className="relative w-24 h-32 sm:w-28 sm:h-36 rounded-2xl overflow-hidden border border-[#C7F36B]/30 bg-[#090B10] shadow-md shrink-0 group">
          <Image
            src="/images/player-hero.jpg"
            alt={player.name}
            fill
            className="object-cover object-top group-hover:scale-105 transition-transform duration-300"
            sizes="112px"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-transparent to-transparent" />
          <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-center">
            <span className="text-[9px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#090B10]/90 text-[#C7F36B] border border-[#C7F36B]/30">
              STAR {player.role.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Player Info & Live Bid Summary */}
        <div className="flex-1 min-w-0 w-full">
          <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
            <div>
              <h2
                className={cn(
                  'font-black text-[#F8FAFC] tracking-tight uppercase leading-tight drop-shadow-sm',
                  compactLandscape ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
                )}
              >
                {player.name}
              </h2>
              <p className={cn('text-[#929BAA] font-medium mt-0.5', compactLandscape ? 'text-xs' : 'text-xs sm:text-sm')}>
                {player.subRole}
              </p>
            </div>

            {/* Base Price Pill */}
            <div className="bg-[#090B10] border border-[#242D3D] px-3 py-1.5 rounded-xl text-right shrink-0">
              <span className="text-[10px] font-mono text-[#929BAA] uppercase block">Base Price</span>
              <span className="font-mono font-bold text-[#F8FAFC] text-sm">
                {formatCrores(player.basePrice)}
              </span>
            </div>
          </div>

          {/* Current Highest Bid & Highest Bidder Highlight Box */}
          {currentBid !== undefined && (
            <div className="mt-3 p-2.5 rounded-xl bg-[#090B10] border border-[#242D3D] flex items-center justify-between gap-2">
              <div>
                <span className="text-[9px] font-mono uppercase text-[#929BAA] block">Current Highest Bid</span>
                <span className="font-mono font-black text-[#C7F36B] text-base sm:text-lg">
                  {formatCrores(currentBid)}
                </span>
              </div>

              <div className="text-right">
                <span className="text-[9px] font-mono uppercase text-[#929BAA] block">Highest Bidder</span>
                <span className="font-bold text-xs sm:text-sm text-[#F8FAFC] flex items-center gap-1.5 justify-end">
                  {leadingFranchiseColor && (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: leadingFranchiseColor }}
                    />
                  )}
                  <span className="truncate max-w-[140px]">{leadingFranchiseName || 'No bids placed yet'}</span>
                </span>
              </div>
            </div>
          )}

          {/* Style & Origin Tags */}
          <div className="flex flex-wrap items-center gap-2 mt-2.5 text-xs text-[#929BAA]">
            <span className="inline-flex items-center gap-1 bg-[#1C2330] px-2.5 py-1 rounded-lg border border-[#242D3D]">
              <span>Country:</span>
              <strong className="text-[#F8FAFC]">{player.nationality}</strong>
            </span>
            <span className="inline-flex items-center gap-1 bg-[#1C2330] px-2.5 py-1 rounded-lg border border-[#242D3D]">
              <span>Age:</span>
              <strong className="text-[#F8FAFC]">{player.age} yrs</strong>
            </span>
            {player.previousFranchise && (
              <span className="inline-flex items-center gap-1 bg-[#1C2330] px-2.5 py-1 rounded-lg border border-[#242D3D]">
                <Shield className="w-3 h-3 text-[#FF9F43]" />
                <span>Prev Club:</span>
                <strong className="text-[#F8FAFC]">{player.previousFranchise}</strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Technical Batting / Bowling Attributes */}
      <div
        className={cn(
          'grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#090B10] p-3 rounded-xl border border-[#242D3D] mb-4 text-xs',
          compactLandscape && 'p-2 mb-2 text-[11px]'
        )}
      >
        <div className="flex items-center justify-between">
          <span className="text-[#929BAA]">Batting Style:</span>
          <span className="text-[#F8FAFC] font-medium">{player.battingStyle}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#929BAA]">Bowling Style:</span>
          <span className="text-[#F8FAFC] font-medium">{player.bowlingStyle}</span>
        </div>
      </div>

      {/* Career Statistics Strip */}
      <div className="relative z-10">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#929BAA] flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#C7F36B]" />
            <span>T20 Career Records</span>
          </span>
        </div>

        {player.stats ? (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {player.stats.matches !== undefined && (
              <div className="bg-[#090B10] border border-[#242D3D] rounded-xl p-2 text-center">
                <span className="text-[10px] uppercase font-mono text-[#929BAA] block mb-0.5">Matches</span>
                <span className="font-mono font-extrabold text-sm sm:text-base text-[#F8FAFC]">
                  {player.stats.matches}
                </span>
              </div>
            )}

            {player.stats.runs !== undefined && (
              <div className="bg-[#090B10] border border-[#242D3D] rounded-xl p-2 text-center">
                <span className="text-[10px] uppercase font-mono text-[#929BAA] block mb-0.5">Runs</span>
                <span className="font-mono font-extrabold text-sm sm:text-base text-[#F8FAFC]">
                  {player.stats.runs}
                </span>
              </div>
            )}

            {player.stats.strikeRate !== undefined && (
              <div className="bg-[#090B10] border border-[#242D3D] rounded-xl p-2 text-center">
                <span className="text-[10px] uppercase font-mono text-[#929BAA] block mb-0.5">Strike Rate</span>
                <span className="font-mono font-extrabold text-sm sm:text-base text-[#C7F36B]">
                  {player.stats.strikeRate}
                </span>
              </div>
            )}

            {player.stats.average !== undefined && (
              <div className="bg-[#090B10] border border-[#242D3D] rounded-xl p-2 text-center">
                <span className="text-[10px] uppercase font-mono text-[#929BAA] block mb-0.5">Average</span>
                <span className="font-mono font-extrabold text-sm sm:text-base text-[#F8FAFC]">
                  {player.stats.average}
                </span>
              </div>
            )}

            {player.stats.wickets !== undefined && (
              <div className="bg-[#090B10] border border-[#242D3D] rounded-xl p-2 text-center">
                <span className="text-[10px] uppercase font-mono text-[#929BAA] block mb-0.5">Wickets</span>
                <span className="font-mono font-extrabold text-sm sm:text-base text-[#FF9F43]">
                  {player.stats.wickets}
                </span>
              </div>
            )}

            {player.stats.economy !== undefined && (
              <div className="bg-[#090B10] border border-[#242D3D] rounded-xl p-2 text-center">
                <span className="text-[10px] uppercase font-mono text-[#929BAA] block mb-0.5">Economy</span>
                <span className="font-mono font-extrabold text-sm sm:text-base text-[#F5C451]">
                  {player.stats.economy}
                </span>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-[#929BAA] italic">
            Verified career statistics not yet recorded.
          </p>
        )}
      </div>
    </div>
  );
}
