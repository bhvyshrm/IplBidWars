'use client';

import React from 'react';
import { Player } from '@/lib/types';
import { Users, Globe, Zap } from 'lucide-react';

interface SquadCompositionBarProps {
  players: (Player & { boughtFor: number })[];
  totalSlots?: number;
  maxOverseas?: number;
}

export function SquadCompositionBar({
  players,
  totalSlots = 25,
  maxOverseas = 8,
}: SquadCompositionBarProps) {
  const batters = players.filter((p) => p.role === 'Batter').length;
  const bowlers = players.filter((p) => p.role === 'Bowler').length;
  const allRounders = players.filter((p) => p.role === 'All-Rounder').length;
  const wicketkeepers = players.filter((p) => p.role === 'Wicketkeeper').length;
  const overseas = players.filter((p) => p.isOverseas).length;

  const totalFilled = players.length;

  return (
    <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-extrabold text-white text-base tracking-wide flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#CCFF00]" />
            <span>Squad Balance & Composition</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Monitor squad limits, role balance, and overseas slots.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono">
          <div className="bg-[#0A0E15] px-3 py-1.5 rounded-xl border border-[#1E2838] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-400">Slots:</span>
            <strong className="text-white font-bold">{totalFilled}/{totalSlots}</strong>
          </div>

          <div className="bg-[#0A0E15] px-3 py-1.5 rounded-xl border border-[#1E2838] flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-slate-400">Overseas:</span>
            <strong className="text-sky-300 font-bold">{overseas}/{maxOverseas}</strong>
          </div>
        </div>
      </div>

      {/* Composition Segment Bars */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-3">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-slate-400 font-medium">Batters</span>
            <span className="font-mono font-bold text-sky-400">{batters}</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-500 rounded-full"
              style={{ width: `${Math.min(100, (batters / 7) * 100)}%` }}
            />
          </div>
        </div>

        <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-3">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-slate-400 font-medium">Bowlers</span>
            <span className="font-mono font-bold text-purple-400">{bowlers}</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-purple-500 rounded-full"
              style={{ width: `${Math.min(100, (bowlers / 8) * 100)}%` }}
            />
          </div>
        </div>

        <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-3">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-slate-400 font-medium">All-Rounders</span>
            <span className="font-mono font-bold text-[#CCFF00]">{allRounders}</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#CCFF00] rounded-full"
              style={{ width: `${Math.min(100, (allRounders / 6) * 100)}%` }}
            />
          </div>
        </div>

        <div className="bg-[#0A0E15] border border-[#1E2838] rounded-xl p-3">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-slate-400 font-medium">Wicketkeepers</span>
            <span className="font-mono font-bold text-amber-400">{wicketkeepers}</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 rounded-full"
              style={{ width: `${Math.min(100, (wicketkeepers / 3) * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
