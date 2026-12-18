'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Crown,
  Globe,
  Info,
  Loader2,
  Play,
  RotateCcw,
  Search,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { AudioControlPill } from '@/components/audio/AudioControlPill';
import { useAudio } from '@/context/AudioContext';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import {
  buildPlayerHighlights,
  type PoolBriefingData,
} from '@/lib/pool-briefing';
import type { Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';

interface PoolBriefingScreenProps {
  roomCode: string;
  briefing: PoolBriefingData;
  userFranchise?: AuctionFranchiseState;
  canStartAuction: boolean;
  isStarting: boolean;
  onStartAuction: () => void;
  onInspectPlayer: (player: Player) => void;
  onRequestExit: () => void;
}

type RoleFilter =
  | 'ALL'
  | 'Batter'
  | 'Bowler'
  | 'All-Rounder'
  | 'Wicketkeeper'
  | 'OVERSEAS'
  | 'MARQUEE';

const PAGE_SIZE = 12;

function getTierBadgeStyle(tier?: string): { label: string; className: string } {
  switch (tier) {
    case 'MARQUEE':
      return {
        label: 'MARQUEE',
        className:
          'bg-gradient-to-r from-[#FFC94A] to-[#FF8138] text-[#071B35] border-[#FFE08F]',
      };
    case 'PREMIUM':
      return {
        label: 'PREMIUM',
        className: 'bg-[#35C5E8]/20 text-[#35C5E8] border-[#35C5E8]/45',
      };
    case 'EMERGING':
      return {
        label: 'EMERGING',
        className: 'bg-[#B8F34A]/20 text-[#B8F34A] border-[#B8F34A]/45',
      };
    case 'REGULAR':
    default:
      return {
        label: 'REGULAR',
        className: 'bg-white/12 text-white/85 border-white/25',
      };
  }
}

export function PoolBriefingScreen({
  roomCode,
  briefing,
  userFranchise,
  canStartAuction,
  isStarting,
  onStartAuction,
  onInspectPlayer,
  onRequestExit,
}: PoolBriefingScreenProps) {
  const { playSound, unlockAudio } = useAudio();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<RoleFilter>('ALL');
  const [page, setPage] = useState(1);
  const [showAllGrid, setShowAllGrid] = useState(false);
  const [showRotateTip, setShowRotateTip] = useState(true);
  const startLockRef = useRef(false);
  const stripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPage(1);
    setSearchQuery('');
    setActiveFilter('ALL');
    setShowAllGrid(false);
    startLockRef.current = false;
  }, [briefing.poolCode, briefing.poolType]);

  useEffect(() => {
    if (!isStarting) {
      startLockRef.current = false;
    }
  }, [isStarting]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return briefing.players.filter((p) => {
      if (activeFilter === 'Batter' && p.role !== 'Batter') return false;
      if (
        activeFilter === 'Bowler' &&
        p.role !== 'Bowler' &&
        p.role !== 'Spinner'
      ) {
        return false;
      }
      if (activeFilter === 'All-Rounder' && p.role !== 'All-Rounder') {
        return false;
      }
      if (activeFilter === 'Wicketkeeper' && p.role !== 'Wicketkeeper') {
        return false;
      }
      if (activeFilter === 'OVERSEAS' && !p.isOverseas) return false;
      if (activeFilter === 'MARQUEE' && p.auctionTier !== 'MARQUEE') {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nationality.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        (p.playerCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [briefing.players, searchQuery, activeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedPlayers = useMemo(() => {
    if (showAllGrid) return filteredPlayers;
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredPlayers.slice(start, start + PAGE_SIZE);
  }, [filteredPlayers, safePage, showAllGrid]);

  const handleFilterChange = (next: RoleFilter) => {
    unlockAudio();
    playSound('selection');
    setActiveFilter(next);
    setPage(1);
    if (stripRef.current) {
      stripRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  };

  const handleScrollStrip = (direction: 'prev' | 'next') => {
    if (!stripRef.current) return;
    const delta = Math.max(240, stripRef.current.clientWidth * 0.78);
    stripRef.current.scrollBy({
      left: direction === 'next' ? delta : -delta,
      behavior: 'smooth',
    });
  };

  const handleStartClick = () => {
    if (!canStartAuction || isStarting || startLockRef.current) return;
    startLockRef.current = true;
    unlockAudio();
    playSound('button-click');
    onStartAuction();
  };

  const filterChips: { id: RoleFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'All Pool', count: briefing.stats.totalPlayers },
    { id: 'Batter', label: 'Batters', count: briefing.stats.batters },
    { id: 'Bowler', label: 'Bowlers', count: briefing.stats.bowlers },
    {
      id: 'All-Rounder',
      label: 'All-Rounders',
      count: briefing.stats.allRounders,
    },
    {
      id: 'Wicketkeeper',
      label: 'Keepers',
      count: briefing.stats.wicketkeepers,
    },
    { id: 'OVERSEAS', label: 'Overseas', count: briefing.stats.overseasPlayers },
    ...(briefing.stats.marqueePlayers > 0
      ? [
          {
            id: 'MARQUEE' as const,
            label: 'Marquee',
            count: briefing.stats.marqueePlayers,
          },
        ]
      : []),
  ];

  const isMarqueePool = briefing.poolType === 'marquee';
  const isReauction = briefing.poolType === 'reauction';

  return (
    <div
      role="region"
      aria-label={`${briefing.title} Player Pool Briefing`}
      data-testid="pool-briefing-screen"
      className="relative min-h-[100dvh] h-[100dvh] w-full flex flex-col justify-between bg-[#061325] text-white select-none overflow-hidden"
    >
      <StadiumIllustration showCrowd={true} showPitch={true} />

      {/* 1. COMPACT SAFE-AREA HEADER */}
      <header className="relative z-20 shrink-0 bg-[#051021]/92 border-b border-white/15 backdrop-blur-md pt-[max(0.45rem,env(safe-area-inset-top))] pl-[max(0.65rem,env(safe-area-inset-left))] pr-[max(0.65rem,env(safe-area-inset-right))]">
        <div className="max-w-7xl mx-auto py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playSound('button-click');
                onRequestExit();
              }}
              className="h-9 px-2.5 rounded-xl bg-[#0D213D] border border-white/15 hover:border-[#FF5D68] text-white/85 flex items-center gap-1 text-xs font-game font-bold shrink-0 cursor-pointer"
              aria-label="Exit auction"
            >
              <ArrowLeft className="w-4 h-4 text-[#FF5D68]" />
              <span className="hidden sm:inline">EXIT</span>
            </button>

            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`px-2 py-0.5 rounded-lg font-game font-black text-[10px] sm:text-xs uppercase shrink-0 border ${
                  isReauction
                    ? 'bg-[#FF8138]/20 text-[#FF8138] border-[#FF8138]/50'
                    : isMarqueePool
                    ? 'bg-gradient-to-r from-[#FFC94A] to-[#FF8138] text-[#071B35] border-[#FFE08F]'
                    : 'bg-[#35C5E8]/20 text-[#35C5E8] border-[#35C5E8]/45'
                }`}
              >
                {briefing.badgeLabel}
              </span>
              <span className="font-numbers font-black text-xs text-[#FFC94A] px-2 py-0.5 rounded-lg bg-[#0D213D] border border-white/15 shrink-0">
                #{roomCode}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0D213D] border border-[#B8F34A]/35 text-[11px] font-game font-bold text-[#B8F34A]">
              <Users className="w-3.5 h-3.5" />
              <span data-testid="briefing-total-count">
                {briefing.stats.totalPlayers}{' '}
                {briefing.stats.totalPlayers === 1 ? 'Player' : 'Players'} Ready
              </span>
            </span>
            <AudioControlPill compact />
          </div>
        </div>
      </header>

      {/* 2. SCROLLABLE BRIEFING BODY */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden pl-[max(0.65rem,env(safe-area-inset-left))] pr-[max(0.65rem,env(safe-area-inset-right))]">
        <div className="max-w-7xl mx-auto py-2.5 sm:py-4 landscape:py-2 space-y-2.5 sm:space-y-3.5 landscape:space-y-2">
          {/* Portrait Mobile Landscape Tip (Non-blocking & Dismissible) */}
          {showRotateTip && (
            <div className="sm:hidden landscape:hidden flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0D2544]/95 border border-[#35C5E8]/45 text-[11px] font-game text-[#9CE7FA]">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="w-4 h-4 text-[#FFC94A] shrink-0 rotate-90" />
                <span className="truncate">
                  Rotate to landscape for the best broadcast arena experience.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowRotateTip(false)}
                className="p-1 text-white/60 hover:text-white shrink-0 cursor-pointer"
                aria-label="Dismiss rotate suggestion"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Pool Hero Banner + Stats Strip */}
          <section className="game-card-elevated p-3 sm:p-4 landscape:p-2.5 border-2 border-[#35C5E8]/45 bg-[#071B35]/92 space-y-2.5 landscape:space-y-2">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-game font-black uppercase tracking-widest text-[#FFC94A]">
                  {isReauction ? (
                    <RotateCcw className="w-3.5 h-3.5" />
                  ) : isMarqueePool ? (
                    <Crown className="w-3.5 h-3.5" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#35C5E8]" />
                  )}
                  <span>PRE-AUCTION POOL BRIEFING</span>
                </div>
                <h1
                  data-testid="briefing-pool-title"
                  className="font-display text-2xl sm:text-4xl landscape:text-2xl md:landscape:text-3xl text-white uppercase tracking-wide leading-none mt-0.5"
                >
                  {briefing.title}
                </h1>
                <p className="text-xs sm:text-sm landscape:text-xs text-white/75 mt-1 line-clamp-2">
                  {briefing.description}
                </p>
              </div>

              {/* Base Price Mix Summary */}
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <span className="px-2.5 py-1 rounded-xl bg-[#0D213D] border border-white/15 text-[11px] font-numbers font-black text-white">
                  Pool: <span className="text-[#B8F34A]">{briefing.stats.totalPlayers}</span>
                </span>
                {briefing.stats.price2Cr > 0 && (
                  <span className="px-2 py-1 rounded-xl bg-[#0D213D] border border-[#FFC94A]/35 text-[10px] font-numbers font-bold text-[#FFC94A]">
                    ₹2 Cr × {briefing.stats.price2Cr}
                  </span>
                )}
                {briefing.stats.price1Cr > 0 && (
                  <span className="px-2 py-1 rounded-xl bg-[#0D213D] border border-[#35C5E8]/35 text-[10px] font-numbers font-bold text-[#35C5E8]">
                    ₹1 Cr × {briefing.stats.price1Cr}
                  </span>
                )}
                {briefing.stats.price50L > 0 && (
                  <span className="px-2 py-1 rounded-xl bg-[#0D213D] border border-white/20 text-[10px] font-numbers font-bold text-white/80">
                    ₹50 L × {briefing.stats.price50L}
                  </span>
                )}
              </div>
            </div>

            {/* Useful Pool Statistics Bar */}
            <div
              data-testid="briefing-stats-grid"
              className="grid grid-cols-3 sm:grid-cols-6 landscape:grid-cols-6 gap-1.5 sm:gap-2"
            >
              <div className="rounded-xl bg-[#0B1E38] border border-white/12 px-2.5 py-1.5 text-center">
                <span className="block text-[9px] font-game uppercase text-white/55">
                  Batters
                </span>
                <span className="font-numbers font-black text-base sm:text-lg text-[#B8F34A]">
                  {briefing.stats.batters}
                </span>
              </div>
              <div className="rounded-xl bg-[#0B1E38] border border-white/12 px-2.5 py-1.5 text-center">
                <span className="block text-[9px] font-game uppercase text-white/55">
                  Bowlers{briefing.stats.spinners > 0 ? ' (Pace/Spin)' : ''}
                </span>
                <span className="font-numbers font-black text-base sm:text-lg text-[#FF8138]">
                  {briefing.stats.bowlers}
                </span>
              </div>
              <div className="rounded-xl bg-[#0B1E38] border border-white/12 px-2.5 py-1.5 text-center">
                <span className="block text-[9px] font-game uppercase text-white/55">
                  All-Rounders
                </span>
                <span className="font-numbers font-black text-base sm:text-lg text-[#FFC94A]">
                  {briefing.stats.allRounders}
                </span>
              </div>
              <div className="rounded-xl bg-[#0B1E38] border border-white/12 px-2.5 py-1.5 text-center">
                <span className="block text-[9px] font-game uppercase text-white/55">
                  Keepers
                </span>
                <span className="font-numbers font-black text-base sm:text-lg text-[#35C5E8]">
                  {briefing.stats.wicketkeepers}
                </span>
              </div>
              <div className="rounded-xl bg-[#0B1E38] border border-white/12 px-2.5 py-1.5 text-center">
                <span className="block text-[9px] font-game uppercase text-white/55">
                  Overseas
                </span>
                <span className="font-numbers font-black text-base sm:text-lg text-[#FFC94A]">
                  {briefing.stats.overseasPlayers}
                </span>
              </div>
              <div className="rounded-xl bg-[#0B1E38] border border-white/12 px-2.5 py-1.5 text-center">
                <span className="block text-[9px] font-game uppercase text-white/55">
                  {briefing.stats.marqueePlayers > 0 ? 'Marquee' : 'Indian'}
                </span>
                <span className="font-numbers font-black text-base sm:text-lg text-white">
                  {briefing.stats.marqueePlayers > 0
                    ? briefing.stats.marqueePlayers
                    : briefing.stats.indianPlayers}
                </span>
              </div>
            </div>
          </section>

          {/* Search & Role Filter Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {filterChips.map((chip) => {
                const active = activeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => handleFilterChange(chip.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-game font-black uppercase whitespace-nowrap border shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B8F34A] text-[#071B35] border-[#D6FFA3]'
                        : 'bg-[#0B1E38]/90 text-white/75 border-white/15 hover:border-[#35C5E8]/50'
                    }`}
                  >
                    {chip.label} ({chip.count})
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search player or country..."
                aria-label="Search players in pool"
                className="w-full bg-[#0B1E38]/95 border border-white/20 focus:border-[#35C5E8] rounded-xl pl-8 pr-7 py-1.5 text-xs font-game text-white placeholder:text-white/40 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-white/50 hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Player Pool Cards */}
          {filteredPlayers.length === 0 ? (
            <div className="game-card p-6 text-center border border-white/15 text-xs font-game text-white/65">
              No players match your current filter in this pool.
            </div>
          ) : (
            <>
              {/* MOBILE LANDSCAPE: Smooth Horizontal Snap Carousel with Next/Prev Arrows */}
              <div className="hidden landscape:block lg:landscape:hidden space-y-2">
                <div className="flex items-center justify-between text-[11px] font-game text-white/70">
                  <span>
                    Swipe or scroll to browse all {filteredPlayers.length} players • Tap any card for stats
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleScrollStrip('prev')}
                      aria-label="Scroll players left"
                      className="w-8 h-8 rounded-lg bg-[#0D213D] border border-white/20 flex items-center justify-center text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScrollStrip('next')}
                      aria-label="Scroll players right"
                      className="w-8 h-8 rounded-lg bg-[#0D213D] border border-white/20 flex items-center justify-center text-white cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  ref={stripRef}
                  data-testid="briefing-horizontal-strip"
                  className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1"
                >
                  {filteredPlayers.map((player) => (
                    <PoolPlayerCard
                      key={player.id}
                      player={player}
                      compact={true}
                      onInspect={() => {
                        unlockAudio();
                        playSound('button-click');
                        onInspectPlayer(player);
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* PORTRAIT MOBILE + TABLET + DESKTOP: Responsive Paginated Grid */}
              <div className="landscape:hidden lg:landscape:block space-y-2.5">
                <div
                  data-testid="briefing-player-grid"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5"
                >
                  {pagedPlayers.map((player) => (
                    <PoolPlayerCard
                      key={player.id}
                      player={player}
                      compact={false}
                      onInspect={() => {
                        unlockAudio();
                        playSound('button-click');
                        onInspectPlayer(player);
                      }}
                    />
                  ))}
                </div>

                {/* Pagination Bar */}
                {filteredPlayers.length > PAGE_SIZE && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-game text-white/65">
                      Showing{' '}
                      <strong className="text-white font-numbers">
                        {showAllGrid
                          ? `1–${filteredPlayers.length}`
                          : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                              safePage * PAGE_SIZE,
                              filteredPlayers.length
                            )}`}
                      </strong>{' '}
                      of{' '}
                      <strong className="text-[#FFC94A] font-numbers">
                        {filteredPlayers.length}
                      </strong>{' '}
                      players
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowAllGrid((v) => !v)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#0D213D] border border-white/15 text-[11px] font-game font-bold text-[#35C5E8] cursor-pointer"
                      >
                        {showAllGrid ? 'Paginate' : 'Show All'}
                      </button>

                      {!showAllGrid && (
                        <>
                          <button
                            type="button"
                            disabled={safePage <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="h-8 px-2.5 rounded-xl bg-[#0D213D] border border-white/15 text-xs font-game font-bold text-white disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            <span>Prev</span>
                          </button>
                          <span className="px-2 font-numbers text-xs font-bold text-white/80">
                            {safePage}/{totalPages}
                          </span>
                          <button
                            type="button"
                            disabled={safePage >= totalPages}
                            onClick={() =>
                              setPage((p) => Math.min(totalPages, p + 1))
                            }
                            className="h-8 px-2.5 rounded-xl bg-[#0D213D] border border-white/15 text-xs font-game font-bold text-white disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                          >
                            <span>Next</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>

      {/* 3. PINNED SAFE-AREA ACTION FOOTER */}
      <footer className="relative z-20 shrink-0 bg-[#051021]/95 border-t-2 border-[#B8F34A]/35 backdrop-blur-lg pb-[max(0.6rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
        <div className="max-w-7xl mx-auto py-2.5 landscape:py-2 flex flex-col sm:flex-row landscape:flex-row items-stretch sm:items-center landscape:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {userFranchise && (
              <FranchiseBadge
                shortName={userFranchise.shortName}
                primaryColor={userFranchise.primaryColor}
                secondaryColor={userFranchise.secondaryColor}
                textColor={userFranchise.textColor}
                size="sm"
                isActive={true}
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-game font-black text-white truncate">
                {userFranchise ? (
                  <>
                    <span>{userFranchise.shortName}</span>
                    <span className="text-[#B8F34A] font-numbers">
                      {formatCrores(userFranchise.purse)}
                    </span>
                    <span className="text-white/55 font-numbers">
                      • {userFranchise.slotsFilled}/{userFranchise.totalSlots}
                    </span>
                  </>
                ) : (
                  <span>SPECTATOR MODE</span>
                )}
              </div>
              <p className="text-[11px] font-game text-white/65 truncate">
                {canStartAuction
                  ? 'Browse the pool at your pace. Bidding opens after a 5-second countdown.'
                  : 'Browse the upcoming pool. Waiting for the host to start the auction...'}
              </p>
            </div>
          </div>

          {canStartAuction ? (
            <button
              type="button"
              disabled={isStarting}
              onClick={handleStartClick}
              data-testid="start-pool-auction-btn"
              className={`arcade-btn min-h-[50px] sm:min-h-[54px] landscape:min-h-[46px] px-7 sm:px-9 text-sm sm:text-base font-black tracking-wider flex items-center justify-center gap-2.5 shrink-0 ${
                isStarting
                  ? 'bg-white/15 text-white/60 border-white/20 cursor-not-allowed shadow-none'
                  : 'arcade-btn-green'
              }`}
            >
              {isStarting ? (
                <Loader2 className="w-5 h-5 animate-spin text-white" />
              ) : (
                <Play className="w-5 h-5 text-[#071B35] fill-[#071B35]" />
              )}
              <span>
                {isStarting ? 'STARTING COUNTDOWN...' : 'START AUCTION'}
              </span>
            </button>
          ) : (
            <div
              data-testid="waiting-host-start-banner"
              className="min-h-[46px] px-5 rounded-2xl bg-[#0D213D] border border-[#35C5E8]/45 text-xs font-game font-bold text-[#35C5E8] flex items-center justify-center shrink-0"
            >
              Waiting for Host to Start Auction...
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

function PoolPlayerCard({
  player,
  compact,
  onInspect,
}: {
  player: Player;
  compact: boolean;
  onInspect: () => void;
}) {
  const tierBadge = getTierBadgeStyle(player.auctionTier);
  const highlights = buildPlayerHighlights(player);

  return (
    <button
      type="button"
      onClick={onInspect}
      data-testid={`briefing-player-card-${player.id}`}
      className={`text-left rounded-2xl bg-[#0A1D36]/95 border border-white/15 hover:border-[#35C5E8]/65 transition-colors p-2.5 sm:p-3 flex items-start gap-2.5 cursor-pointer group ${
        compact ? 'w-[265px] shrink-0 snap-start' : 'w-full'
      }`}
    >
      <div
        className="relative w-14 h-16 sm:w-16 sm:h-[74px] rounded-xl border border-[#35C5E8]/40 flex items-center justify-center shrink-0 overflow-hidden"
        style={{
          background: `linear-gradient(180deg, ${
            player.accentColor || '#35C5E8'
          }30 0%, #071B35 100%)`,
        }}
      >
        <CartoonPlayerArt
          name={player.name}
          role={player.role}
          playerCode={player.playerCode}
          playerTier={player.playerTier}
          cappedStatus={player.cappedStatus}
          avatarConfig={player.avatarConfig}
          profileImageUrl={player.profileImageUrl}
          accentColor={player.accentColor}
          size="sm"
          isOverseas={player.isOverseas}
        />
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-start justify-between gap-1.5">
          <h3 className="font-game font-black text-xs sm:text-sm text-white leading-tight truncate group-hover:text-[#B8F34A] transition-colors">
            {player.name}
          </h3>
          <span className="font-numbers font-black text-xs text-[#FFC94A] shrink-0">
            {formatCrores(player.basePrice)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1 text-[10px] font-game">
          <span className="px-1.5 py-0.5 rounded bg-[#071B35] border border-white/15 text-[#B8F34A] font-bold">
            {player.role}
          </span>
          <span className="text-[#35C5E8] font-bold truncate max-w-[100px]">
            {player.nationality}
          </span>
          {player.isOverseas && (
            <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#FFC94A]/15 text-[#FFC94A] border border-[#FFC94A]/35 text-[9px] font-black">
              <Globe className="w-2.5 h-2.5" /> OS
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span
            className={`px-1.5 py-0.5 rounded border text-[9px] font-game font-black uppercase ${tierBadge.className}`}
          >
            {tierBadge.label}
          </span>
          {player.cappedStatus && (
            <span className="px-1.5 py-0.5 rounded bg-white/8 text-[9px] font-game text-white/70">
              {player.cappedStatus}
            </span>
          )}
          <Info className="w-3 h-3 text-white/35 group-hover:text-[#35C5E8] ml-auto" />
        </div>

        {highlights.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {highlights.map((hl) => (
              <span
                key={hl}
                className="px-1.5 py-0.5 rounded bg-[#071B35]/90 border border-white/10 text-[9px] font-game text-white/75 truncate max-w-full"
              >
                {hl}
              </span>
            ))}
          </div>
        )}
      </div>
    </button>
  );
}
