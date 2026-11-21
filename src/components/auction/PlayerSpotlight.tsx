'use client';

import React from 'react';
import { Player } from '@/lib/types';
import { formatCrores, cn } from '@/lib/utils';
import { RoleBadge, OverseasBadge, StatusBadge } from '@/components/ui/Badge';
import { Activity } from 'lucide-react';

interface PlayerSpotlightProps {
  player: Player;
  currentBid?: number;
  leadingFranchiseName?: string;
  compactLandscape?: boolean;
}

export function PlayerSpotlight({
  player,
  compactLandscape = false,
}: PlayerSpotlightProps) {
  return (
    <div
      className={cn(
        'bg-[#101520] border border-[#1E2838] rounded-2xl overflow-hidden transition-all duration-300 relative',
        compactLandscape ? 'p-3' : 'p-5 sm:p-6'
      )}
    >
      {/* Background stadium atmosphere glow */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-[#CCFF00]/10 via-transparent to-transparent pointer-events-none rounded-full blur-3xl -mr-20 -mt-20" />

      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 relative z-10">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 bg-[#080B10] px-2.5 py-1 rounded-md border border-[#1E2838]">
            {player.marqueeTier}
          </span>
          <RoleBadge role={player.role} size={compactLandscape ? 'xs' : 'sm'} />
          {player.isOverseas && <OverseasBadge size={compactLandscape ? 'xs' : 'sm'} />}
        </div>
        <StatusBadge status={player.status} />
      </div>

      {/* Player Main Bio & Name */}
      <div className={cn('relative z-10', compactLandscape ? 'mb-2' : 'mb-5')}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              className={cn(
                'font-black text-white tracking-tight uppercase leading-none drop-shadow-sm',
                compactLandscape ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-4xl'
              )}
            >
              {player.name}
            </h2>
            <p className={cn('text-slate-400 font-medium mt-1', compactLandscape ? 'text-xs' : 'text-sm')}>
              {player.subRole}
            </p>
          </div>

          {/* Base Price Badge */}
          <div className="bg-[#080B10] border border-[#1E2838] px-3 py-1.5 rounded-xl text-right shrink-0">
            <span className="text-[10px] font-mono text-slate-400 uppercase block">Base Price</span>
            <span className="font-mono font-bold text-slate-200 text-sm">
              {formatCrores(player.basePrice)}
            </span>
          </div>
        </div>

        {/* Style & Origin Tags */}
        <div className="flex flex-wrap items-center gap-2 mt-2.5 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1 bg-[#161D2B] px-2.5 py-1 rounded-lg border border-[#1E2838]">
            <span className="text-slate-400">Nationality:</span>
            <strong className="text-slate-200">{player.nationality}</strong>
          </span>
          <span className="inline-flex items-center gap-1 bg-[#161D2B] px-2.5 py-1 rounded-lg border border-[#1E2838]">
            <span className="text-slate-400">Age:</span>
            <strong className="text-slate-200">{player.age} yrs</strong>
          </span>
          {player.previousFranchise && (
            <span className="inline-flex items-center gap-1 bg-[#161D2B] px-2.5 py-1 rounded-lg border border-[#1E2838]">
              <span className="text-slate-400">Prev Team:</span>
              <strong className="text-slate-200">{player.previousFranchise}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Technical Attributes */}
      <div
        className={cn(
          'grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#0A0E15] p-3 rounded-xl border border-[#1E2838] mb-4 text-xs',
          compactLandscape && 'hidden sm:grid p-2 mb-2 text-[11px]'
        )}
      >
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Batting Style:</span>
          <span className="text-slate-200 font-medium">{player.battingStyle}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Bowling Style:</span>
          <span className="text-slate-200 font-medium">{player.bowlingStyle}</span>
        </div>
      </div>

      {/* Career Statistics Strip */}
      <div className="relative z-10">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#CCFF00]" />
            <span>T20 Franchise Career Statistics</span>
          </span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-2 text-center">
            <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">Matches</span>
            <span className="font-mono font-extrabold text-sm sm:text-base text-white">
              {player.stats.matches}
            </span>
          </div>

          {player.stats.runs !== undefined && (
            <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-2 text-center">
              <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">Runs</span>
              <span className="font-mono font-extrabold text-sm sm:text-base text-white">
                {player.stats.runs}
              </span>
            </div>
          )}

          {player.stats.strikeRate !== undefined && (
            <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-2 text-center">
              <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">Strike Rate</span>
              <span className="font-mono font-extrabold text-sm sm:text-base text-[#CCFF00]">
                {player.stats.strikeRate}
              </span>
            </div>
          )}

          {player.stats.average !== undefined && (
            <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-2 text-center">
              <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">Average</span>
              <span className="font-mono font-extrabold text-sm sm:text-base text-white">
                {player.stats.average}
              </span>
            </div>
          )}

          {player.stats.wickets !== undefined && (
            <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-2 text-center">
              <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">Wickets</span>
              <span className="font-mono font-extrabold text-sm sm:text-base text-sky-400">
                {player.stats.wickets}
              </span>
            </div>
          )}

          {player.stats.economy !== undefined && (
            <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-2 text-center">
              <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">Economy</span>
              <span className="font-mono font-extrabold text-sm sm:text-base text-amber-400">
                {player.stats.economy}
              </span>
            </div>
          )}

          {player.stats.bestFigures && (
            <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-2 text-center col-span-3 sm:col-span-2">
              <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">Best BBI</span>
              <span className="font-mono font-extrabold text-sm sm:text-base text-white">
                {player.stats.bestFigures}
              </span>
            </div>
          )}

          {player.stats.catches !== undefined && (
            <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-2 text-center">
              <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">Catches</span>
              <span className="font-mono font-extrabold text-sm sm:text-base text-white">
                {player.stats.catches}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
