'use client';

import React from 'react';
import { Player, Franchise } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Gavel, ArrowRight } from 'lucide-react';

interface SoldOverlayProps {
  player: Player;
  soldPrice: number;
  winnerFranchise: Franchise | undefined;
  onNext: () => void;
  onDismiss: () => void;
}

export function SoldOverlay({
  player,
  soldPrice,
  winnerFranchise,
  onNext,
  onDismiss,
}: SoldOverlayProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in zoom-in-95 duration-200">
      <div className="w-full max-w-lg bg-[#101520] border-2 border-amber-400 rounded-3xl p-6 sm:p-8 text-center shadow-[0_0_60px_rgba(245,158,11,0.35)] relative overflow-hidden">
        {/* Glow backdrop */}
        <div className="absolute inset-0 bg-radial from-amber-500/10 via-transparent to-transparent pointer-events-none" />

        {/* Hammer Stamp */}
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 p-0.5 mx-auto mb-4 shadow-[0_0_25px_rgba(245,158,11,0.4)] flex items-center justify-center">
          <div className="w-full h-full bg-[#080B10] rounded-[14px] flex items-center justify-center">
            <Gavel className="w-8 h-8 text-amber-400 animate-bounce" />
          </div>
        </div>

        {/* SOLD Badge */}
        <div className="inline-block px-4 py-1.5 rounded-full bg-amber-500/20 border border-amber-400 text-amber-300 font-mono font-black text-sm tracking-widest uppercase mb-3">
          HAMMER HAS DROPPED • SOLD!
        </div>

        {/* Player Name */}
        <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight uppercase mb-1">
          {player.name}
        </h2>
        <p className="text-sm text-slate-400 mb-6">
          {player.role} • {player.nationality}
        </p>

        {/* Sold Details Box */}
        <div className="bg-[#0A0E15] border border-[#1E2838] rounded-2xl p-5 mb-6">
          <div className="grid grid-cols-2 gap-4 divide-x divide-[#1E2838]">
            <div>
              <span className="text-xs uppercase font-mono text-slate-400 block mb-1">
                Final Winning Bid
              </span>
              <span className="text-2xl sm:text-3xl font-mono font-black text-amber-400">
                {formatCrores(soldPrice)}
              </span>
            </div>

            <div className="pl-4 text-left">
              <span className="text-xs uppercase font-mono text-slate-400 block mb-1">
                Acquired By
              </span>
              {winnerFranchise ? (
                <div className="flex items-center gap-2">
                  <div
                    className="w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                    style={{ backgroundColor: winnerFranchise.primaryColor }}
                  >
                    {winnerFranchise.shortName}
                  </div>
                  <span className="font-bold text-white text-sm truncate">
                    {winnerFranchise.name}
                  </span>
                </div>
              ) : (
                <span className="font-bold text-white text-sm">Winning Franchise</span>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button fullWidth variant="gold" size="md" onClick={onNext} rightIcon={<ArrowRight className="w-4 h-4" />}>
            Next Player on Block
          </Button>
          <Button fullWidth variant="secondary" size="md" onClick={onDismiss}>
            Inspect Auction Arena
          </Button>
        </div>
      </div>
    </div>
  );
}
