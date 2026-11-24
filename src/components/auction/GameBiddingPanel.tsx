'use client';

import React, { useState } from 'react';
import { Franchise, Player } from '@/lib/types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { formatCrores } from '@/lib/utils';
import { Gavel, Swords, XCircle, ArrowRight, Sparkles } from 'lucide-react';
import { useAudio } from '@/context/AudioContext';

interface GameBiddingPanelProps {
  player?: Player;
  currentBid: number;
  userFranchise: Franchise;
  leadingFranchise?: Franchise;
  onPlaceBid: (amount: number) => void;
  onSimulateRivalBid: () => void;
  onDropHammer: () => void;
  onCallUnsold: () => void;
  onNextPlayer: () => void;
}

export function GameBiddingPanel({
  currentBid,
  userFranchise,
  leadingFranchise,
  onPlaceBid,
  onSimulateRivalBid,
  onDropHammer,
  onCallUnsold,
  onNextPlayer,
}: GameBiddingPanelProps) {
  const { playSound } = useAudio();
  const [selectedIncrement, setSelectedIncrement] = useState<number>(0.5);

  // Calculate default next bid
  const nextBidAmount = Number((currentBid + selectedIncrement).toFixed(2));
  const canAfford = userFranchise.purse >= nextBidAmount;
  const isAlreadyLeading = leadingFranchise?.id === userFranchise.id;

  const quickIncrements = [
    { label: '+25 L', value: 0.25 },
    { label: '+50 L', value: 0.5 },
    { label: '+1.0 Cr', value: 1.0 },
    { label: '+2.0 Cr', value: 2.0 },
  ];

  const handleBidSubmit = () => {
    if (!canAfford) {
      playSound('insufficient-purse');
      return;
    }
    onPlaceBid(nextBidAmount);
  };

  const handleSelectIncrement = (val: number) => {
    playSound('selection');
    setSelectedIncrement(val);
  };

  const handleHover = () => {
    playSound('button-hover');
  };

  return (
    <div className="w-full game-card p-3 sm:p-4 border-2 border-[#35C5E8]/40 shadow-[0_12px_40px_rgba(0,0,0,0.7)] select-none">
      {/* 1. User Franchise Status Bar */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-white/15">
        <div className="flex items-center gap-2.5">
          <FranchiseBadge
            shortName={userFranchise.shortName}
            primaryColor={userFranchise.primaryColor}
            secondaryColor={userFranchise.secondaryColor}
            size="sm"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-game font-black text-xs sm:text-sm text-white uppercase">
                {userFranchise.name}
              </span>
              <span className="text-[9px] font-game font-bold uppercase text-[#071B35] bg-[#35C5E8] px-1.5 py-0.2 rounded">
                YOU
              </span>
            </div>
            <p className="text-[11px] text-white/60 font-game">
              Remaining Purse:{' '}
              <span className="font-numbers font-black text-[#B8F34A]">
                {formatCrores(userFranchise.purse)}
              </span>
            </p>
          </div>
        </div>

        {/* Demo Indicator */}
        <div className="flex items-center gap-2">
          {isAlreadyLeading && (
            <span className="font-game font-black text-[10px] text-[#071B35] bg-[#B8F34A] px-2 py-0.5 rounded-full animate-pulse">
              YOU HOLD TOP BID!
            </span>
          )}
          <span className="font-game font-bold text-[10px] text-[#FF8138] bg-[#FF8138]/20 border border-[#FF8138]/40 px-2 py-0.5 rounded-full uppercase">
            DEMO MODE
          </span>
        </div>
      </div>

      {/* 2. Quick Increment Selector Buttons */}
      <div className="flex items-center justify-between gap-1.5 mb-3">
        <span className="text-[10px] font-game font-bold text-white/60 uppercase tracking-wider hidden sm:inline">
          INCREMENT:
        </span>
        <div className="grid grid-cols-4 gap-1.5 flex-1 max-w-sm">
          {quickIncrements.map((inc) => (
            <button
              key={inc.value}
              type="button"
              onClick={() => handleSelectIncrement(inc.value)}
              onMouseEnter={handleHover}
              className={`py-1 sm:py-1.5 px-2 rounded-xl font-game font-black text-xs sm:text-sm uppercase transition-all border ${
                selectedIncrement === inc.value
                  ? 'bg-gradient-to-r from-[#FFC94A] to-[#FF8138] text-[#071B35] border-white shadow-[0_0_10px_rgba(255,201,74,0.4)]'
                  : 'bg-[#071B35] text-white/70 border-white/10 hover:border-white/30'
              }`}
            >
              {inc.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Main Action Row: Huge Arcade BID Button & Rival Outbid simulator */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 mb-3">
        {/* Large Primary BID Button (7 cols) */}
        <div className="sm:col-span-8">
          <button
            type="button"
            onClick={handleBidSubmit}
            onMouseEnter={handleHover}
            className={`arcade-btn w-full py-3 sm:py-4 px-4 text-base sm:text-lg flex items-center justify-center gap-2.5 tracking-wide ${
              canAfford
                ? 'arcade-btn-green'
                : 'bg-red-950/40 text-red-400 border-red-500/50 hover:bg-red-900/40 shadow-none cursor-pointer'
            }`}
          >
            <Gavel className="w-5 h-5 text-[#071B35]" />
            <span>
              {canAfford ? `RAISE PADDLE • ${formatCrores(nextBidAmount)}` : 'INSUFFICIENT PURSE'}
            </span>
            <Sparkles className="w-4 h-4 text-[#071B35]" />
          </button>
        </div>

        {/* Rival Outbid Simulation Button (4 cols) */}
        <div className="sm:col-span-4">
          <button
            type="button"
            onClick={onSimulateRivalBid}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-orange w-full py-3 sm:py-4 px-3 text-xs sm:text-sm flex items-center justify-center gap-1.5"
            title="Simulate competing franchise placing a counter-bid"
          >
            <Swords className="w-4 h-4" />
            <span>RIVAL COUNTER-BID</span>
          </button>
        </div>
      </div>

      {/* 4. Host Demo Controls (SOLD, UNSOLD, NEXT) */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 flex-wrap">
        <span className="text-[10px] font-game font-bold text-white/50 uppercase">
          AUCTIONEER TOOLS:
        </span>
        <div className="flex items-center gap-2">
          {/* Drop Hammer (SOLD) */}
          <button
            type="button"
            onClick={onDropHammer}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs text-[#B8F34A] border-[#B8F34A]/40 flex items-center gap-1.5 hover:border-[#B8F34A]"
          >
            <Gavel className="w-3.5 h-3.5" />
            <span>HAMMER DOWN (SOLD)</span>
          </button>

          {/* Call Unsold */}
          <button
            type="button"
            onClick={onCallUnsold}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs text-[#FF5D68] border-[#FF5D68]/40 flex items-center gap-1.5 hover:border-[#FF5D68]"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>PASS (UNSOLD)</span>
          </button>

          {/* Next Player */}
          <button
            type="button"
            onClick={onNextPlayer}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs text-[#35C5E8] border-[#35C5E8]/40 flex items-center gap-1.5 hover:border-[#35C5E8]"
          >
            <span>NEXT PLAYER</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
