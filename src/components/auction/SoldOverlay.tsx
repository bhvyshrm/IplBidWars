'use client';

import React from 'react';
import { Player, Franchise } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Gavel, ArrowRight, Sparkles } from 'lucide-react';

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
      <div className="w-full max-w-lg bg-[#141821] border-2 border-[#C7F36B] rounded-3xl p-6 sm:p-8 text-center shadow-[0_0_60px_rgba(199,243,107,0.35)] relative overflow-hidden">
        {/* Glow backdrop */}
        <div className="absolute inset-0 bg-radial from-[#C7F36B]/15 via-transparent to-transparent pointer-events-none" />

        {/* Hammer Stamp Icon */}
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#C7F36B] to-[#7CB305] p-0.5 mx-auto mb-4 shadow-[0_0_25px_rgba(199,243,107,0.4)] flex items-center justify-center animate-stamp">
          <div className="w-full h-full bg-[#090B10] rounded-[14px] flex items-center justify-center">
            <Gavel className="w-8 h-8 text-[#C7F36B]" />
          </div>
        </div>

        {/* SOLD Badge */}
        <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#C7F36B]/20 border border-[#C7F36B] text-[#C7F36B] font-mono font-black text-sm tracking-widest uppercase mb-3">
          <Sparkles className="w-4 h-4" />
          <span>HAMMER DROPPED • SOLD!</span>
        </div>

        {/* Player Name */}
        <h2 className="text-3xl sm:text-4xl font-black text-[#F8FAFC] tracking-tight uppercase mb-1">
          {player.name}
        </h2>
        <p className="text-sm text-[#929BAA] mb-6">
          {player.role} • {player.nationality}
        </p>

        {/* Sold Details Box */}
        <div className="bg-[#090B10] border border-[#242D3D] rounded-2xl p-5 mb-6">
          <div className="grid grid-cols-2 gap-4 divide-x divide-[#242D3D]">
            <div>
              <span className="text-xs uppercase font-mono text-[#929BAA] block mb-1">
                Final Winning Bid
              </span>
              <span className="text-2xl sm:text-3xl font-mono font-black text-[#C7F36B]">
                {formatCrores(soldPrice)}
              </span>
            </div>

            <div className="pl-4 text-left">
              <span className="text-xs uppercase font-mono text-[#929BAA] block mb-1">
                Acquired By
              </span>
              {winnerFranchise ? (
                <div className="flex items-center gap-2 mt-1">
                  <div
                    className="w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                    style={{ backgroundColor: winnerFranchise.primaryColor }}
                  >
                    {winnerFranchise.shortName}
                  </div>
                  <span className="font-bold text-[#F8FAFC] text-sm truncate">
                    {winnerFranchise.name}
                  </span>
                </div>
              ) : (
                <span className="font-bold text-[#F8FAFC] text-sm">Winning Franchise</span>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button fullWidth variant="primary" size="md" onClick={onNext} rightIcon={<ArrowRight className="w-4 h-4 text-[#090B10]" />}>
            Next Player on Block
          </Button>
          <Button fullWidth variant="secondary" size="md" onClick={onDismiss}>
            Back to Arena View
          </Button>
        </div>
      </div>
    </div>
  );
}
