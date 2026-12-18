'use client';

import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Globe,
  Info,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import {
  buildPlayerHighlights,
  type PoolBriefingData,
} from '@/lib/pool-briefing';
import type { Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface PoolPreviewStepProps {
  briefing: PoolBriefingData;
  onInspectPlayer: (player: Player) => void;
}

type PoolFilter =
  | 'ALL'
  | 'MARQUEE'
  | 'Batter'
  | 'Bowler'
  | 'All-Rounder'
  | 'Wicketkeeper'
  | 'OVERSEAS';

const PAGE_SIZE = 10;

function getTierBadge(tier?: string): { label: string; className: string } {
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
    default:
      return {
        label: 'REGULAR',
        className: 'bg-white/12 text-white/85 border-white/25',
      };
  }
}

export function PoolPreviewStep({
  briefing,
  onInspectPlayer,
}: PoolPreviewStepProps) {
  const { playSound } = useAudio();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<PoolFilter>('ALL');
  const [page, setPage] = useState(1);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return briefing.players.filter((p) => {
      if (activeFilter === 'MARQUEE' && p.auctionTier !== 'MARQUEE') {
        return false;
      }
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
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredPlayers.slice(start, start + PAGE_SIZE);
  }, [filteredPlayers, safePage]);

  const filterChips: { id: PoolFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'All', count: briefing.stats.totalPlayers },
    ...(briefing.stats.marqueePlayers > 0
      ? [
          {
            id: 'MARQUEE' as const,
            label: 'Marquee',
            count: briefing.stats.marqueePlayers,
          },
        ]
      : []),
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
  ];

  const isMarqueePool = briefing.poolType === 'marquee';

  return (
    <div
      data-testid="onboarding-pool-step"
      className="w-full max-w-5xl mx-auto space-y-3 sm:space-y-3.5 landscape:space-y-2"
    >
      {/* Pool Category & Stats Header */}
      <section className="game-card-elevated p-3.5 sm:p-4 landscape:p-3 border-2 border-[#35C5E8]/45 bg-[#071B35]/94 space-y-2.5 landscape:space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-game font-black uppercase tracking-widest text-[#FFC94A]">
              {isMarqueePool ? (
                <Crown className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#35C5E8]" />
              )}
              <span>STEP 5 • UPCOMING PLAYER POOL • {briefing.badgeLabel}</span>
            </div>
            <h2
              data-testid="onboarding-pool-title"
              className="font-display text-3xl sm:text-4xl landscape:text-2xl text-white uppercase tracking-wide leading-none mt-0.5"
            >
              {briefing.title}
            </h2>
            <p className="text-xs landscape:text-[11px] text-white/75 mt-1">
              {briefing.description}
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <span
              data-testid="onboarding-pool-count"
              className="px-3 py-1 rounded-xl bg-[#0D213D] border border-[#B8F34A]/45 text-xs font-numbers font-black text-[#B8F34A] flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {briefing.stats.totalPlayers}{' '}
                {briefing.stats.totalPlayers === 1 ? 'Player' : 'Players'}
              </span>
            </span>
            {briefing.stats.marqueePlayers > 0 && (
              <span className="px-2.5 py-1 rounded-xl bg-[#FFC94A]/15 border border-[#FFC94A]/45 text-[11px] font-game font-black text-[#FFC94A] flex items-center gap-1">
                <Crown className="w-3 h-3" />
                {briefing.stats.marqueePlayers} Marquee
              </span>
            )}
          </div>
        </div>

        {/* Compact Breakdown Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
          <div className="rounded-lg bg-[#0B1E38] border border-white/10 px-2 py-1">
            <span className="text-[9px] font-game uppercase text-white/55 block">
              Batters
            </span>
            <span className="font-numbers font-black text-sm text-[#B8F34A]">
              {briefing.stats.batters}
            </span>
          </div>
          <div className="rounded-lg bg-[#0B1E38] border border-white/10 px-2 py-1">
            <span className="text-[9px] font-game uppercase text-white/55 block">
              Bowlers
            </span>
            <span className="font-numbers font-black text-sm text-[#FF8138]">
              {briefing.stats.bowlers}
            </span>
          </div>
          <div className="rounded-lg bg-[#0B1E38] border border-white/10 px-2 py-1">
            <span className="text-[9px] font-game uppercase text-white/55 block">
              All-Rounders
            </span>
            <span className="font-numbers font-black text-sm text-[#FFC94A]">
              {briefing.stats.allRounders}
            </span>
          </div>
          <div className="rounded-lg bg-[#0B1E38] border border-white/10 px-2 py-1">
            <span className="text-[9px] font-game uppercase text-white/55 block">
              Keepers
            </span>
            <span className="font-numbers font-black text-sm text-[#35C5E8]">
              {briefing.stats.wicketkeepers}
            </span>
          </div>
          <div className="rounded-lg bg-[#0B1E38] border border-white/10 px-2 py-1">
            <span className="text-[9px] font-game uppercase text-white/55 block">
              Overseas
            </span>
            <span className="font-numbers font-black text-sm text-[#FFC94A]">
              {briefing.stats.overseasPlayers}
            </span>
          </div>
          <div className="rounded-lg bg-[#0B1E38] border border-white/10 px-2 py-1">
            <span className="text-[9px] font-game uppercase text-white/55 block">
              ₹2 Cr Base
            </span>
            <span className="font-numbers font-black text-sm text-white">
              {briefing.stats.price2Cr}
            </span>
          </div>
        </div>
      </section>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {filterChips.map((chip) => {
            const active = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  playSound('selection');
                  setActiveFilter(chip.id);
                  setPage(1);
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-game font-black uppercase whitespace-nowrap border shrink-0 transition-colors cursor-pointer ${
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

        <div className="relative w-full sm:w-60 shrink-0">
          <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search player, role, country..."
            aria-label="Search upcoming players"
            className="w-full bg-[#0B1E38]/95 border border-white/20 focus:border-[#35C5E8] rounded-xl pl-8 pr-7 py-1.5 text-xs font-game text-white placeholder:text-white/40 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setPage(1);
              }}
              aria-label="Clear player search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-white/50 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Player Pool Browser */}
      {filteredPlayers.length === 0 ? (
        <div className="game-card p-6 text-center border border-white/15 text-xs font-game text-white/65">
          No players match your filter in this upcoming pool.
        </div>
      ) : (
        <div className="space-y-2.5">
          <div
            data-testid="onboarding-pool-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-2"
          >
            {pagedPlayers.map((player) => {
              const tier = getTierBadge(player.auctionTier);
              const isMarquee = player.auctionTier === 'MARQUEE';
              const highlights = buildPlayerHighlights(player);
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    onInspectPlayer(player);
                  }}
                  data-testid={`onboarding-pool-player-${player.id}`}
                  className={`text-left rounded-2xl p-2.5 border transition-colors flex items-center gap-2.5 cursor-pointer group ${
                    isMarquee
                      ? 'bg-gradient-to-r from-[#122646] to-[#0A1C35] border-[#FFC94A]/60 hover:border-[#FFC94A]'
                      : 'bg-[#0A1D36]/95 border-white/15 hover:border-[#35C5E8]/65'
                  }`}
                >
                  <div
                    className="w-12 h-14 rounded-xl border border-[#35C5E8]/35 flex items-center justify-center shrink-0 overflow-hidden"
                    style={{
                      background: `linear-gradient(180deg, ${
                        player.accentColor || '#35C5E8'
                      }28 0%, #071B35 100%)`,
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
                      size="xs"
                      isOverseas={player.isOverseas}
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-game font-black text-xs sm:text-sm text-white truncate group-hover:text-[#B8F34A]">
                        {player.name}
                      </span>
                      <span className="font-numbers font-black text-xs sm:text-sm text-[#FFC94A] shrink-0">
                        {formatCrores(player.basePrice)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 text-[10px] font-game">
                      <span className="px-1.5 py-0.2 rounded bg-[#071B35] border border-white/15 text-[#B8F34A] font-bold">
                        {player.role}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded border text-[9px] font-black uppercase ${tier.className}`}
                      >
                        {isMarquee && '★ '}
                        {tier.label}
                      </span>
                      <span className="text-[#35C5E8] font-bold truncate max-w-[95px]">
                        {player.nationality}
                      </span>
                      {player.isOverseas && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-[#FFC94A]">
                          <Globe className="w-2.5 h-2.5" /> OS
                        </span>
                      )}
                      <Info className="w-3 h-3 text-white/35 group-hover:text-[#35C5E8] ml-auto shrink-0" />
                    </div>

                    {highlights.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {highlights.slice(0, 2).map((hl) => (
                          <span
                            key={hl}
                            className="px-1.5 py-0.2 rounded bg-[#071B35]/90 border border-white/10 text-[9px] font-game text-white/70 truncate max-w-full"
                          >
                            {hl}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {filteredPlayers.length > PAGE_SIZE && (
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] font-game">
              <span className="text-white/65">
                Showing{' '}
                <strong className="text-white font-numbers">
                  {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredPlayers.length)}
                </strong>{' '}
                of{' '}
                <strong className="text-[#FFC94A] font-numbers">
                  {filteredPlayers.length}
                </strong>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[36px] px-2.5 rounded-xl bg-[#0D213D] border border-white/15 text-xs font-game font-bold text-white disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="font-numbers font-bold text-white/80 px-1.5">
                  {safePage}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[36px] px-2.5 rounded-xl bg-[#0D213D] border border-white/15 text-xs font-game font-bold text-white disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
