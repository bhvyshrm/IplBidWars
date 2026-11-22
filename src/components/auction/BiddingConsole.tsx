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
  maxTimerSeconds = 15,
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
  const isUrgent = timerSeconds <= 6 && timerSeconds > 3;
  const isCritical = timerSeconds <= 3;

  // Percentage for countdown progress bar
  const timerPercentage = Math.max(0, Math.min(100, (timerSeconds / maxTimerSeconds) * 100));

  return (
    <div
      className={cn(
        'bg-[#141821] border rounded-3xl transition-all duration-200 relative overflow-hidden flex flex-col justify-between shadow-2xl',
        isCritical
          ? 'border-[#FF5D68]/80 shadow-[0_0_35px_rgba(255,93,104,0.3)]'
          : isUrgent
          ? 'border-[#FF9F43]/70 shadow-[0_0_30px_rgba(255,159,67,0.25)]'
          : 'border-[#242D3D]',
        compactLandscape ? 'p-3' : 'p-5 sm:p-6'
      )}
    >
      {/* Top Console Bar */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#242D3D]">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-[#C7F36B] animate-pulse" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#F8FAFC]">
            Live Bidding Console
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30 hidden sm:inline-block font-bold">
            FRONTEND SIMULATION
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Sound Toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-1.5 rounded-xl bg-[#1C2330] border border-[#242D3D] text-[#929BAA] hover:text-[#F8FAFC] transition-colors cursor-pointer"
            title={soundEnabled ? 'Mute sound alerts' : 'Enable sound alerts'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-[#C7F36B]" /> : <VolumeX className="w-4 h-4 text-[#929BAA]" />}
          </button>
        </div>
      </div>

      {/* Center Stage: Current Bid & Countdown Timer */}
      <div className={cn('grid grid-cols-1 md:grid-cols-2 gap-4 items-center my-3.5', compactLandscape && 'my-2 gap-2')}>
        {/* Left: Giant Current Bid Display */}
        <div className="bg-[#090B10] border border-[#242D3D] rounded-2xl p-4 text-center sm:text-left relative overflow-hidden">
          <div className="flex items-center justify-between text-xs font-mono uppercase text-[#929BAA] mb-1">
            <span>Current Highest Bid</span>
            {isUserLeading && (
              <span className="px-2 py-0.5 rounded-full bg-[#C7F36B]/20 text-[#C7F36B] font-bold text-[10px] border border-[#C7F36B]/40">
                YOU ARE WINNING
              </span>
            )}
          </div>

          <div className="text-3xl sm:text-5xl font-black text-[#F8FAFC] tracking-tight tabular-nums drop-shadow-[0_0_15px_rgba(199,243,107,0.18)]">
            {formatCrores(currentBid)}
          </div>

          {/* Leading Bidder Strip */}
          <div className="mt-2 pt-2 border-t border-[#242D3D] flex items-center justify-between text-xs">
            <span className="text-[#929BAA]">Leading Franchise:</span>
            <div className="flex items-center gap-1.5">
              {leadingFranchise ? (
                <>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: leadingFranchise.primaryColor }}
                  />
                  <strong className="text-[#F8FAFC] font-bold">{leadingFranchise.name}</strong>
                </>
              ) : (
                <span className="text-[#929BAA] italic">Awaiting first paddle</span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Countdown Clock & Animated Progress Bar */}
        <div
          className={cn(
            'bg-[#090B10] border rounded-2xl p-4 flex flex-col items-center justify-center text-center relative overflow-hidden',
            isCritical
              ? 'border-[#FF5D68] bg-[#FF5D68]/10'
              : isUrgent
              ? 'border-[#FF9F43] bg-[#FF9F43]/10'
              : 'border-[#242D3D]'
          )}
        >
          <div className="flex items-center gap-1.5 text-xs font-mono uppercase text-[#929BAA] mb-1">
            <Clock className="w-3.5 h-3.5" />
            <span>Auction Hammer Clock</span>
          </div>

          {/* Digital Timer */}
          <div
            className={cn(
              'text-4xl sm:text-5xl font-black font-mono tracking-tighter tabular-nums transition-all my-0.5',
              isCritical
                ? 'text-[#FF5D68] animate-pulse scale-105'
                : isUrgent
                ? 'text-[#FF9F43]'
                : 'text-[#C7F36B]'
            )}
          >
            00:{timerSeconds < 10 ? `0${timerSeconds}` : timerSeconds}
          </div>

          {/* Animated Horizontal Progress Bar */}
          <div className="w-full bg-[#141821] h-2 rounded-full overflow-hidden mt-1.5 border border-[#242D3D]">
            <div
              className={cn(
                'h-full transition-all duration-300 rounded-full',
                isCritical
                  ? 'bg-[#FF5D68]'
                  : isUrgent
                  ? 'bg-[#FF9F43]'
                  : 'bg-[#C7F36B]'
              )}
              style={{ width: `${timerPercentage}%` }}
            />
          </div>

          {/* Hammer Call Stage Indicator */}
          <div className="mt-2 flex items-center gap-1.5">
            <span
              className={cn(
                'text-xs font-bold uppercase tracking-wider',
                hammerStage === 1 && 'text-[#FF9F43] font-black',
                hammerStage === 2 && 'text-[#FF5D68] font-black animate-pulse',
                hammerStage === 3 && 'text-[#F8FAFC] font-black',
                hammerStage === 0 && 'text-[#929BAA]'
              )}
            >
              {hammerStage === 1
                ? '🔨 Going Once!'
                : hammerStage === 2
                ? '🔨 Going Twice!!'
                : hammerStage === 3
                ? 'SOLD TO WINNER!'
                : 'Bids Active (Paddle Up)'}
            </span>
          </div>
        </div>
      </div>

      {/* Dynamic Increments Selector */}
      <div className="mb-3">
        <div className="text-[11px] font-mono uppercase tracking-wider text-[#929BAA] mb-1.5 flex items-center justify-between">
          <span>Select Bid Raise Increment</span>
          <span className="text-[#929BAA]">Your Next Bid: <strong className="text-[#F8FAFC] font-mono">{formatCrores(nextBidAmount)}</strong></span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {incrementOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setSelectedIncrement(opt.value)}
              className={cn(
                'py-2 px-1 rounded-xl text-xs font-mono font-bold tracking-tight transition-all border cursor-pointer active:scale-95',
                selectedIncrement === opt.value
                  ? 'bg-[#C7F36B] text-[#090B10] border-[#C7F36B] shadow-[0_0_15px_rgba(199,243,107,0.3)]'
                  : 'bg-[#1C2330] text-[#F8FAFC] border-[#242D3D] hover:border-[#323D52]'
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
          leftIcon={<Gavel className="w-5 h-5 text-[#090B10]" />}
          className="text-base sm:text-lg font-black uppercase tracking-wider shadow-[0_0_25px_rgba(199,243,107,0.3)]"
        >
          PLACE BID — {formatCrores(nextBidAmount)}
        </Button>
      </div>

      {/* Simulation Playground Controls */}
      <div className="pt-3 border-t border-[#242D3D] bg-[#090B10]/90 -mx-5 -mb-5 sm:-mx-6 sm:-mb-6 p-4 rounded-b-3xl">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#929BAA] flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-[#FF9F43]" />
            <span>Interactive Demo Controls</span>
          </span>
          <span className="text-[10px] text-[#929BAA]">Local frontend mock simulation</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Button
            size="compact"
            variant="secondary"
            onClick={onSimulateRivalBid}
            leftIcon={<TrendingUp className="w-3 h-3 text-[#C7F36B]" />}
            className="text-xs font-bold"
          >
            Rival Outbid
          </Button>

          <Button
            size="compact"
            variant="gold"
            onClick={onDropHammer}
            leftIcon={<CheckCircle2 className="w-3 h-3 text-[#090B10]" />}
            className="text-xs font-bold"
          >
            Hammer: Sold
          </Button>

          <Button
            size="compact"
            variant="danger"
            onClick={onCallUnsold}
            leftIcon={<XCircle className="w-3 h-3 text-[#FF5D68]" />}
            className="text-xs font-bold"
          >
            Hammer: Unsold
          </Button>

          <Button
            size="compact"
            variant="outline"
            onClick={onNextPlayer}
            leftIcon={<RotateCcw className="w-3 h-3 text-[#929BAA]" />}
            className="text-xs font-bold"
          >
            Next Player
          </Button>
        </div>
      </div>
    </div>
  );
}
