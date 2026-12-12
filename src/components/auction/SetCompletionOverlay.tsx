'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Trophy,
  Sparkles,
  Layers,
  Eye,
  Play,
  Shield,
  Archive,
  Users,
  CheckCircle2,
  XCircle,
  Coins,
  Clock,
  Loader2,
} from 'lucide-react';
import type {
  CompletedSetSummary,
  NextSetSummary,
} from '@/lib/realtime/auction-types';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface SetCompletionOverlayProps {
  isFinalAuctionComplete: boolean;
  completedSet: CompletedSetSummary;
  nextSet: NextSetSummary | null;
  overallStats: {
    totalPlayers: number;
    soldPlayers: number;
    unsoldPlayers: number;
    totalAmountSpent: number;
    setOUnsoldCount: number;
  };
  canControlSet: boolean;
  isSubmittingNextSet?: boolean;
  hasUserFranchise: boolean;
  isDemo?: boolean;
  isSinglePlayer?: boolean;
  onContinueToNextSet: (nextSetCode: string) => void;
  onPreviewNextSet: (setCode: string) => void;
  onViewAllSets: () => void;
  onViewMySquad: () => void;
  onViewTeamComparison?: () => void;
}

const CONFETTI_PIECES = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: `${(i * 4.5 + 3) % 96}%`,
  color: ['#B8F34A', '#FFC94A', '#35C5E8', '#FF8138', '#FFFFFF'][i % 5],
  delay: `${((i * 0.19) % 2.4).toFixed(2)}s`,
  duration: `${(2.8 + (i % 5) * 0.35).toFixed(2)}s`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 10)}px`,
  size: i % 3 === 0 ? 10 : 7,
}));

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}

function useAnimatedCounter(
  target: number,
  durationMs: number,
  reducedMotion: boolean,
  decimals = 0
): number {
  const [value, setValue] = useState(reducedMotion ? target : 0);

  useEffect(() => {
    if (reducedMotion) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      setValue(
        decimals > 0
          ? Number(current.toFixed(decimals))
          : Math.round(current)
      );
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setValue(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, reducedMotion, decimals]);

  return value;
}

export function SetCompletionOverlay({
  isFinalAuctionComplete,
  completedSet,
  nextSet,
  overallStats,
  canControlSet,
  isSubmittingNextSet = false,
  hasUserFranchise,
  isDemo = false,
  isSinglePlayer = false,
  onContinueToNextSet,
  onPreviewNextSet,
  onViewAllSets,
  onViewMySquad,
  onViewTeamComparison,
}: SetCompletionOverlayProps) {
  const { playSound } = useAudio();
  const reducedMotion = usePrefersReducedMotion();
  const [showNextStepPanel, setShowNextStepPanel] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setShowNextStepPanel(true);
      return;
    }
    const timer = setTimeout(() => setShowNextStepPanel(true), 850);
    return () => clearTimeout(timer);
  }, [reducedMotion, completedSet.setCode, isFinalAuctionComplete]);

  const animTotal = useAnimatedCounter(completedSet.totalPlayers, 750, reducedMotion);
  const animSold = useAnimatedCounter(completedSet.soldPlayers, 850, reducedMotion);
  const animUnsold = useAnimatedCounter(completedSet.unsoldPlayers, 850, reducedMotion);
  const animSpent = useAnimatedCounter(
    completedSet.totalAmountSpent,
    950,
    reducedMotion,
    2
  );
  const animRemaining = useAnimatedCounter(
    completedSet.remainingInPool,
    900,
    reducedMotion
  );

  const confettiElements = useMemo(() => CONFETTI_PIECES, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        isFinalAuctionComplete
          ? 'Main Auction Completed'
          : `${completedSet.setName} Completed`
      }
      data-testid="set-completion-overlay"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-[#050E1D]/90 backdrop-blur-lg overflow-y-auto select-none"
    >
      {/* Lightweight Stadium Lights & Confetti Celebration */}
      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="fixed inset-0 overflow-hidden pointer-events-none"
        >
          <div className="absolute -top-24 left-1/4 w-72 h-72 rounded-full bg-[#B8F34A]/15 blur-3xl" />
          <div className="absolute -top-24 right-1/4 w-72 h-72 rounded-full bg-[#FFC94A]/15 blur-3xl" />
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-56 h-56 rounded-full border-2 border-[#FFC94A]/30 animate-firework-ring" />
          <div
            className="absolute top-1/3 left-1/3 w-40 h-40 rounded-full border-2 border-[#35C5E8]/30 animate-firework-ring"
            style={{ animationDelay: '0.7s' }}
          />
          {confettiElements.map((piece) => (
            <div
              key={piece.id}
              className="absolute top-0 rounded-sm animate-confetti-fall"
              style={
                {
                  left: piece.left,
                  width: `${piece.size}px`,
                  height: `${piece.size * 1.4}px`,
                  backgroundColor: piece.color,
                  '--confetti-delay': piece.delay,
                  '--confetti-duration': piece.duration,
                  '--confetti-drift': piece.drift,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      <div className="relative z-10 w-full max-w-3xl game-card-elevated border-2 border-[#FFC94A]/70 p-5 sm:p-7 shadow-[0_24px_90px_rgba(0,0,0,0.92)] my-auto">
        {/* Celebration Header */}
        <div className="text-center mb-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FFC94A]/20 border border-[#FFC94A]/50 text-[#FFC94A] font-game font-black text-[11px] uppercase tracking-wider mb-2.5">
            <Trophy className="w-4 h-4" />
            <span>
              {isFinalAuctionComplete
                ? `FINAL SET COMPLETED • SET ${completedSet.setCode}`
                : `SET ${completedSet.setCode} ROUND COMPLETE`}
            </span>
          </div>

          <h2 className="font-display text-4xl sm:text-6xl uppercase tracking-wider text-white leading-none drop-shadow-[0_4px_24px_rgba(184,243,74,0.45)] animate-set-complete-title">
            {isFinalAuctionComplete ? 'MAIN AUCTION COMPLETED!' : 'SET COMPLETED!'}
          </h2>

          <p className="font-game font-black text-base sm:text-xl text-[#B8F34A] mt-1.5 uppercase tracking-wide">
            {completedSet.setName}
          </p>
          <p className="text-xs font-game text-white/65">
            Set Code: <strong className="text-[#FFC94A]">{completedSet.setCode}</strong> •{' '}
            Category: <strong className="text-[#35C5E8]">{completedSet.setCategory}</strong>
          </p>
        </div>

        {/* Animated Set Statistics Grid */}
        <div
          data-testid="set-completion-stats"
          className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-5"
        >
          <div className="bg-[#071B35]/95 border border-white/15 rounded-2xl p-3 text-center">
            <Users className="w-4 h-4 text-[#35C5E8] mx-auto mb-1" />
            <span className="text-[10px] font-game uppercase text-white/55 block">
              Total Players
            </span>
            <span className="font-numbers font-black text-2xl text-white">
              {animTotal}
            </span>
          </div>

          <div className="bg-[#071B35]/95 border border-[#B8F34A]/40 rounded-2xl p-3 text-center">
            <CheckCircle2 className="w-4 h-4 text-[#B8F34A] mx-auto mb-1" />
            <span className="text-[10px] font-game uppercase text-white/55 block">
              Players Sold
            </span>
            <span className="font-numbers font-black text-2xl text-[#B8F34A]">
              {animSold}
            </span>
          </div>

          <div className="bg-[#071B35]/95 border border-[#FF5D68]/40 rounded-2xl p-3 text-center">
            <XCircle className="w-4 h-4 text-[#FF5D68] mx-auto mb-1" />
            <span className="text-[10px] font-game uppercase text-white/55 block">
              Players Unsold
            </span>
            <span className="font-numbers font-black text-2xl text-[#FF5D68]">
              {animUnsold}
            </span>
          </div>

          <div className="bg-[#071B35]/95 border border-[#FFC94A]/40 rounded-2xl p-3 text-center">
            <Coins className="w-4 h-4 text-[#FFC94A] mx-auto mb-1" />
            <span className="text-[10px] font-game uppercase text-white/55 block">
              Total Spent
            </span>
            <span className="font-numbers font-black text-lg sm:text-xl text-[#FFC94A]">
              {formatCrores(animSpent)}
            </span>
          </div>

          <div className="col-span-2 sm:col-span-1 bg-[#071B35]/95 border border-[#35C5E8]/40 rounded-2xl p-3 text-center">
            <Clock className="w-4 h-4 text-[#35C5E8] mx-auto mb-1" />
            <span className="text-[10px] font-game uppercase text-white/55 block">
              Remaining
            </span>
            <span className="font-numbers font-black text-2xl text-[#35C5E8]">
              {animRemaining}
            </span>
            <span className="text-[9px] font-game text-white/45 block">
              {completedSet.remainingInSet} in Set • {completedSet.remainingInPool} in Pool
            </span>
          </div>
        </div>

        {/* Next-Step Screen OR Final Main-Auction Completion Screen */}
        <div
          className={`transition-all duration-300 ${
            showNextStepPanel
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-3 pointer-events-none'
          }`}
        >
          {!isFinalAuctionComplete && nextSet ? (
            <div
              data-testid="next-set-prompt"
              className="rounded-2xl bg-[#071B35]/95 border-2 border-[#35C5E8]/50 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-game font-black uppercase tracking-wider text-[#35C5E8]">
                    <Sparkles className="w-3.5 h-3.5" />
                    UP NEXT IN AUCTION SEQUENCE
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide leading-tight mt-0.5">
                    {nextSet.name}
                  </h3>
                  <p className="text-xs font-game text-white/70">
                    Category: <strong className="text-white">{nextSet.category}</strong> •{' '}
                    Players:{' '}
                    <strong className="font-numbers text-[#FFC94A]">
                      {nextSet.totalPlayers} Players
                    </strong>{' '}
                    ({nextSet.remainingPlayers} Remaining)
                  </p>
                </div>

                <span className="px-3 py-1.5 rounded-xl bg-[#102847] border border-[#FFC94A]/45 font-display text-2xl text-[#FFC94A] shrink-0 self-start sm:self-center">
                  SET {nextSet.code}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playSound('button-click');
                      onPreviewNextSet(nextSet.code);
                    }}
                    data-testid="preview-next-set-btn"
                    className="arcade-btn arcade-btn-dark px-3.5 py-2.5 text-xs flex items-center gap-1.5 border-[#35C5E8]/45 text-[#35C5E8]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Next Set</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playSound('button-click');
                      onViewAllSets();
                    }}
                    data-testid="view-all-sets-btn"
                    className="arcade-btn arcade-btn-dark px-3.5 py-2.5 text-xs flex items-center gap-1.5"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#FFC94A]" />
                    <span>View All Sets</span>
                  </button>
                </div>

                {canControlSet ? (
                  <button
                    type="button"
                    disabled={isSubmittingNextSet}
                    onClick={() => {
                      playSound('button-click');
                      onContinueToNextSet(nextSet.code);
                    }}
                    data-testid="continue-next-set-btn"
                    className="arcade-btn arcade-btn-green px-5 py-3 text-xs sm:text-sm flex items-center justify-center gap-2"
                  >
                    {isSubmittingNextSet ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#071B35]" />
                    ) : (
                      <Play className="w-4 h-4 text-[#071B35]" />
                    )}
                    <span>
                      {isSubmittingNextSet
                        ? `Starting Set ${nextSet.code}...`
                        : `Continue to Next Set (${nextSet.code})`}
                    </span>
                  </button>
                ) : (
                  <div className="px-4 py-2.5 rounded-xl bg-[#101C32] border border-white/15 text-xs font-game text-white/75 text-center">
                    Waiting for host to start Set {nextSet.code}...
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              data-testid="overall-auction-completion-panel"
              className="rounded-2xl bg-[#071B35]/95 border-2 border-[#B8F34A]/60 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-game font-black uppercase tracking-wider text-[#B8F34A]">
                    OVERALL MAIN-AUCTION SUMMARY (SETS A → P)
                  </span>
                  <p className="text-xs font-game text-white/75 mt-1">
                    All{' '}
                    <strong className="font-numbers text-white">
                      {overallStats.totalPlayers}
                    </strong>{' '}
                    eligible players across main sets have been processed:{' '}
                    <strong className="font-numbers text-[#B8F34A]">
                      {overallStats.soldPlayers} Sold
                    </strong>
                    ,{' '}
                    <strong className="font-numbers text-[#FF5D68]">
                      {overallStats.unsoldPlayers} Unsold
                    </strong>
                    , Total Spend:{' '}
                    <strong className="font-numbers text-[#FFC94A]">
                      {formatCrores(overallStats.totalAmountSpent)}
                    </strong>
                    .
                  </p>
                </div>
              </div>

              {/* Separate Set O Stage Notice */}
              <div className="rounded-xl bg-[#231428]/90 border border-[#FF8138]/50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <Archive className="w-4 h-4 text-[#FF8138] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-game font-black text-xs text-[#FF8138] uppercase block">
                      Set O — Dynamic Unsold Players Stage ({overallStats.setOUnsoldCount})
                    </span>
                    <span className="text-[11px] font-game text-white/70">
                      Capped players marked unsold remain logged in Set O as a separate stage outside the main A → P sequence.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    onViewAllSets();
                  }}
                  className="arcade-btn arcade-btn-dark px-3 py-1.5 text-[11px] border-[#FF8138]/45 text-[#FF8138] shrink-0"
                >
                  Inspect Set O &amp; Sets
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    onViewAllSets();
                  }}
                  data-testid="view-all-sets-btn"
                  className="arcade-btn arcade-btn-dark px-4 py-2.5 text-xs flex items-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5 text-[#35C5E8]" />
                  <span>View All Sets</span>
                </button>

                {hasUserFranchise && (
                  <button
                    type="button"
                    onClick={() => {
                      playSound('button-click');
                      onViewMySquad();
                    }}
                    className="arcade-btn arcade-btn-green px-5 py-2.5 text-xs sm:text-sm flex items-center gap-1.5"
                  >
                    <Shield className="w-4 h-4 text-[#071B35]" />
                    <span>VIEW MY SQUAD</span>
                  </button>
                )}

                {onViewTeamComparison && (
                  <button
                    type="button"
                    onClick={() => {
                      playSound('button-click');
                      onViewTeamComparison();
                    }}
                    className="arcade-btn arcade-btn-orange px-5 py-2.5 text-xs sm:text-sm flex items-center gap-1.5"
                  >
                    <Trophy className="w-4 h-4 text-[#071B35]" />
                    <span>TEAM COMPARISON</span>
                  </button>
                )}

                <Link
                  href={isDemo ? '/' : isSinglePlayer ? '/single-player' : '/rooms'}
                  className="arcade-btn arcade-btn-dark px-4 py-2.5 text-xs"
                >
                  {isDemo
                    ? 'BACK HOME'
                    : isSinglePlayer
                    ? 'BACK TO SOLO SETUP'
                    : 'BACK TO ROOMS'}
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
