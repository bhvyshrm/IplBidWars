'use client';

import React, { useState } from 'react';
import { Franchise, Player } from '@/lib/types';
import { formatCrores, cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import {
  Gavel,
  Clock,
  TrendingUp,
  Volume2,
  VolumeX,
  RotateCcw,
  Zap,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

interface BiddingConsoleProps {
  player?: Player;
  currentBid: number;
  leadingFranchise: Franchise | undefined;
  userFranchise: Franchise | undefined;
  timerSeconds: number;
  maxTimerSeconds?: number;
  isTimerRunning?: boolean;
  hammerStage: number; // 0 = none, 1 = once, 2 = twice, 3 = sold
  onPlaceBid: (amount: number) => void;
  onSimulateRivalBid: () => void;
  onDropHammer: () => void;
  onCallUnsold: () => void;
  onNextPlayer: () => void;
  onResetAuction?: () => void;
  compactLandscape?: boolean;
}

export function BiddingConsole({
  currentBid,
  leadingFranchise,
  userFranchise,
  timerSeconds,
  hammerStage,
  onPlaceBid,
  onSimulateRivalBid,
  onDropHammer,
  onCallUnsold,
  onNextPlayer,
  compactLandscape = false,
}: BiddingConsoleProps) {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedIncrement, setSelectedIncrement] = useState<number>(0.5); // Default +50 Lakhs

  // Increments
  const incrementOptions = [
    { label: '+₹20 L', value: 0.2 },
    { label: '+₹50 L', value: 0.5 },
    { label: '+₹1.00 Cr', value: 1.0 },
    { label: '+₹2.00 Cr', value: 2.0 },
  ];

  const nextBidAmount = Number((currentBid + selectedIncrement).toFixed(2));
  const isUserLeading = leadingFranchise?.id === userFranchise?.id;

  // Timer color states
  const isUrgent = timerSeconds <= 5;
  const isCritical = timerSeconds <= 3;

  return (
    <div
      className={cn(
        'bg-[#101520] border rounded-2xl transition-all duration-200 relative overflow-hidden flex flex-col justify-between',
        isCritical
          ? 'border-red-500/60 shadow-[0_0_35px_rgba(239,68,68,0.25)]'
          : isUrgent
          ? 'border-amber-500/50 shadow-[0_0_30px_rgba(245,158,11,0.2)]'
          : 'border-[#1E2838] shadow-xl',
        compactLandscape ? 'p-3' : 'p-5 sm:p-6'
      )}
    >
      {/* Top Console Bar */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E2838]">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-[#CCFF00] animate-pulse" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
            Live Bidding Arena
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Sound Toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-1.5 rounded-lg bg-[#161D2B] border border-[#1E2838] text-slate-400 hover:text-white transition-colors"
            title={soundEnabled ? 'Mute sound alerts' : 'Enable sound alerts'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-[#CCFF00]" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
        </div>
      </div>

      {/* Center Stage: Current Bid & Countdown Timer */}
      <div className={cn('grid grid-cols-1 md:grid-cols-2 gap-4 items-center my-3', compactLandscape && 'my-2 gap-2')}>
        {/* Left: Giant Current Bid Display */}
        <div className="bg-[#080B10] border border-[#1E2838] rounded-2xl p-4 text-center sm:text-left relative overflow-hidden">
          <div className="flex items-center justify-between text-xs font-mono uppercase text-slate-400 mb-1">
            <span>Current Highest Bid</span>
            {isUserLeading && (
              <span className="px-2 py-0.5 rounded bg-[#CCFF00]/20 text-[#CCFF00] font-bold text-[10px] border border-[#CCFF00]/40">
                YOU ARE LEADING
              </span>
            )}
          </div>

          <div className="text-3xl sm:text-5xl font-black text-white tracking-tight tabular-nums drop-shadow-[0_0_15px_rgba(204,255,0,0.15)]">
            {formatCrores(currentBid)}
          </div>

          {/* Leading Bidder Strip */}
          <div className="mt-2 pt-2 border-t border-[#1E2838] flex items-center justify-between text-xs">
            <span className="text-slate-400">Holding Bidder:</span>
            <div className="flex items-center gap-1.5">
              {leadingFranchise ? (
                <>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: leadingFranchise.primaryColor }}
                  />
                  <strong className="text-white font-bold">{leadingFranchise.name}</strong>
                </>
              ) : (
                <span className="text-slate-500 italic">No bids yet</span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Countdown Clock & Hammer Status */}
        <div
          className={cn(
            'bg-[#080B10] border rounded-2xl p-4 flex flex-col items-center justify-center text-center relative overflow-hidden',
            isCritical
              ? 'border-red-500 bg-red-950/20'
              : isUrgent
              ? 'border-amber-500 bg-amber-950/20'
              : 'border-[#1E2838]'
          )}
        >
          <div className="flex items-center gap-1.5 text-xs font-mono uppercase text-slate-400 mb-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Auction Hammer Timer</span>
          </div>

          {/* Digital Timer */}
          <div
            className={cn(
              'text-4xl sm:text-5xl font-black font-mono tracking-tighter tabular-nums transition-all',
              isCritical
                ? 'text-red-400 animate-bounce'
                : isUrgent
                ? 'text-amber-400'
                : 'text-[#CCFF00]'
            )}
          >
            00:{timerSeconds < 10 ? `0${timerSeconds}` : timerSeconds}
          </div>

          {/* Hammer Call Stage Indicator */}
          <div className="mt-1.5 flex items-center gap-1.5">
            <span
              className={cn(
                'text-xs font-bold uppercase tracking-wider',
                hammerStage === 1 && 'text-amber-400',
                hammerStage === 2 && 'text-rose-400 font-black animate-pulse',
                hammerStage === 3 && 'text-white font-black',
                hammerStage === 0 && 'text-slate-400'
              )}
            >
              {hammerStage === 1
                ? '🔨 Going Once!'
                : hammerStage === 2
                ? '🔨 Going Twice!!'
                : hammerStage === 3
                ? 'SOLD!'
                : 'Bidding Active'}
            </span>
          </div>
        </div>
      </div>

      {/* Dynamic Increments Selector */}
      <div className="mb-3">
        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5 flex items-center justify-between">
          <span>Select Bid Raise Increment</span>
          <span className="text-slate-400">Next Bid: <strong className="text-white font-mono">{formatCrores(nextBidAmount)}</strong></span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {incrementOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setSelectedIncrement(opt.value)}
              className={cn(
                'py-2 px-1 rounded-xl text-xs font-mono font-bold tracking-tight transition-all border cursor-pointer',
                selectedIncrement === opt.value
                  ? 'bg-[#CCFF00] text-black border-[#CCFF00] shadow-[0_0_15px_rgba(204,255,0,0.3)]'
                  : 'bg-[#161D2B] text-slate-300 border-[#1E2838] hover:border-[#2A384E] hover:text-white'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Place Bid Button */}
      <div className="mb-4">
        <Button
          fullWidth
          size={compactLandscape ? 'md' : 'lg'}
          variant="primary"
          onClick={() => onPlaceBid(nextBidAmount)}
          leftIcon={<Gavel className="w-5 h-5 text-black" />}
          className="text-base sm:text-lg font-black"
        >
          PLACE BID — {formatCrores(nextBidAmount)}
        </Button>
      </div>

      {/* Simulation Playground Controls */}
      <div className="pt-3 border-t border-[#1E2838] bg-[#0A0E15]/80 -mx-5 -mb-5 sm:-mx-6 sm:-mb-6 p-4 rounded-b-2xl">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Interactive Demo Controls</span>
          </span>
          <span className="text-[10px] text-slate-400">Simulate auction events</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Button
            size="compact"
            variant="secondary"
            onClick={onSimulateRivalBid}
            leftIcon={<TrendingUp className="w-3 h-3 text-[#CCFF00]" />}
          >
            Rival Outbid
          </Button>

          <Button
            size="compact"
            variant="gold"
            onClick={onDropHammer}
            leftIcon={<CheckCircle2 className="w-3 h-3 text-black" />}
          >
            Hammer: Sold
          </Button>

          <Button
            size="compact"
            variant="danger"
            onClick={onCallUnsold}
            leftIcon={<XCircle className="w-3 h-3 text-rose-300" />}
          >
            Hammer: Unsold
          </Button>

          <Button
            size="compact"
            variant="outline"
            onClick={onNextPlayer}
            leftIcon={<RotateCcw className="w-3 h-3 text-slate-400" />}
          >
            Next Player
          </Button>
        </div>
      </div>
    </div>
  );
}
