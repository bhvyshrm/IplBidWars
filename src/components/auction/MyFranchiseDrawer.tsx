'use client';

import React, { useEffect, useState } from 'react';
import { X, Wallet, Users, Globe, ShieldCheck, ArrowUpDown } from 'lucide-react';
import type { Player } from '@/lib/types';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { ContextualHint } from '@/components/ui/ContextualHint';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface MyFranchiseDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  franchise: AuctionFranchiseState | undefined;
  isOwnFranchise: boolean;
  playersCatalog: Player[];
  onInspectPlayer?: (player: Player) => void;
}

type RoleFilterOption =
  | 'ALL'
  | 'Batter'
  | 'Bowler'
  | 'Spinner'
  | 'All-Rounder'
  | 'Wicketkeeper';
type SortOption = 'recent' | 'price_desc' | 'price_asc' | 'role';

export function MyFranchiseDrawer({
  isOpen,
  onClose,
  franchise,
  isOwnFranchise,
  playersCatalog,
  onInspectPlayer,
}: MyFranchiseDrawerProps) {
  const { playSound } = useAudio();
  const [roleFilter, setRoleFilter] = useState<RoleFilterOption>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSound('button-click');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, playSound]);

  if (!isOpen || !franchise) return null;

  const remainingSlots = Math.max(0, franchise.totalSlots - franchise.slotsFilled);
  const minRequiredRemaining = Math.max(
    0,
    franchise.minSquad - franchise.slotsFilled
  );
  const purchasedList = franchise.purchasedPlayers
    .map((entry) => {
      const player = playersCatalog.find((p) => p.id === entry.playerId);
      return player ? { player, price: entry.price } : null;
    })
    .filter(Boolean) as { player: Player; price: number }[];

  const roleCounts = {
    Batter: purchasedList.filter((i) => i.player.role === 'Batter').length,
    Bowler: purchasedList.filter((i) => i.player.role === 'Bowler').length,
    Spinner: purchasedList.filter((i) => i.player.role === 'Spinner').length,
    'All-Rounder': purchasedList.filter((i) => i.player.role === 'All-Rounder').length,
    Wicketkeeper: purchasedList.filter((i) => i.player.role === 'Wicketkeeper').length,
  };

  const indianCount = purchasedList.filter((i) => !i.player.isOverseas).length;
  const cappedCount = purchasedList.filter(
    (i) => i.player.cappedStatus !== 'Uncapped'
  ).length;
  const uncappedCount = purchasedList.length - cappedCount;

  const missingCoreRoles: string[] = [];
  if (roleCounts.Wicketkeeper === 0) missingCoreRoles.push('Wicketkeeper');
  if (roleCounts.Spinner === 0) missingCoreRoles.push('Spinner');
  if (roleCounts.Bowler === 0) missingCoreRoles.push('Pace Bowler');
  if (roleCounts['All-Rounder'] === 0) missingCoreRoles.push('All-Rounder');
  if (roleCounts.Batter < 2) missingCoreRoles.push('Top-Order Batters');

  const filteredList = purchasedList
    .filter((entry) =>
      roleFilter === 'ALL' ? true : entry.player.role === roleFilter
    )
    .slice()
    .sort((a, b) => {
      if (sortBy === 'price_desc') return b.price - a.price;
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'role') return a.player.role.localeCompare(b.player.role);
      return 0;
    });

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none flex items-end lg:items-stretch justify-center lg:justify-start">
      <div
        className="fixed inset-0 bg-[#040D1B]/75 lg:bg-black/50 backdrop-blur-sm lg:backdrop-blur-none pointer-events-auto"
        onClick={() => {
          playSound('button-click');
          onClose();
        }}
      />

      <aside
        aria-label={isOwnFranchise ? 'My Franchise' : `${franchise.name} Squad`}
        className="relative z-50 pointer-events-auto w-full lg:max-w-sm max-h-[86dvh] lg:max-h-full lg:h-full bg-[#071B35]/98 backdrop-blur-xl rounded-t-3xl lg:rounded-none border-t-4 lg:border-t-0 lg:border-r-4 shadow-[0_-20px_60px_rgba(0,0,0,0.85)] lg:shadow-[20px_0_60px_rgba(0,0,0,0.85)] flex flex-col animate-sheet-up lg:animate-in lg:slide-in-from-left duration-200 pb-[env(safe-area-inset-bottom)] lg:pb-0"
        style={{ borderColor: franchise.primaryColor }}
      >
        {/* Mobile Drag Handle */}
        <div className="lg:hidden pt-2.5 pb-1 flex justify-center shrink-0 bg-[#051225] rounded-t-3xl">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>
        {/* Header */}
        <div
          className="p-4 border-b border-white/15 flex items-center justify-between gap-2 bg-[#051225] relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-1.5"
            style={{
              background: `linear-gradient(90deg, ${franchise.primaryColor}, ${franchise.secondaryColor})`,
            }}
          />
          <div className="flex items-center gap-3 min-w-0 mt-0.5">
            <FranchiseBadge
              shortName={franchise.shortName}
              primaryColor={franchise.primaryColor}
              secondaryColor={franchise.secondaryColor}
              textColor={franchise.textColor}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="font-game font-black text-[10px] uppercase px-1.5 py-0.5 rounded border"
                  style={{
                    backgroundColor: franchise.primaryColor,
                    borderColor: franchise.secondaryColor,
                    color: franchise.textColor,
                  }}
                >
                  {isOwnFranchise ? 'MY FRANCHISE' : 'FRANCHISE VIEW'}
                </span>
                {franchise.managerName && (
                  <span className="text-[10px] text-white/80 font-bold truncate">
                    • {franchise.managerName}
                  </span>
                )}
              </div>
              <h2 className="font-display text-2xl text-white uppercase tracking-wide truncate leading-tight mt-0.5">
                {franchise.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white hover:border-[#FF8138] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Close franchise panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Metrics Grid */}
        <div className="p-3.5 grid grid-cols-2 gap-2 border-b border-white/10">
          <div className="bg-[#101C32] border border-[#B8F34A]/35 rounded-2xl p-2.5">
            <div className="flex items-center justify-between mb-1">
              <span className="font-game text-[10px] font-bold uppercase text-white/60 flex items-center gap-1">
                <Wallet className="w-3 h-3 text-[#B8F34A]" />
                PURSE LEFT
              </span>
              <ContextualHint
                title="Remaining Purse"
                text="Available budget from server auction state. Winning a bid deducts the hammer price from this purse."
                align="left"
              />
            </div>
            <div className="font-numbers font-black text-xl text-[#B8F34A]">
              {formatCrores(franchise.purse)}
            </div>
            <span className="text-[10px] font-numbers text-white/60 block">
              Start: {formatCrores(franchise.initialPurse)} • Spent: {formatCrores(franchise.spent)}
            </span>
          </div>

          <div className="bg-[#101C32] border border-[#35C5E8]/35 rounded-2xl p-2.5">
            <div className="flex items-center justify-between mb-1">
              <span className="font-game text-[10px] font-bold uppercase text-white/60 flex items-center gap-1">
                <Users className="w-3 h-3 text-[#35C5E8]" />
                SQUAD SLOTS
              </span>
            </div>
            <div className="font-numbers font-black text-xl text-white">
              {franchise.slotsFilled}{' '}
              <span className="text-sm text-white/45">/ {franchise.totalSlots}</span>
            </div>
            <span className="text-[10px] font-game text-[#35C5E8]">
              {remainingSlots} open slots
            </span>
          </div>

          <div className="bg-[#101C32]/80 border border-white/10 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-[10px] font-game text-white/65 flex items-center gap-1">
              <Globe className="w-3 h-3 text-[#FFC94A]" />
              IND / OS
            </span>
            <span className="font-numbers font-black text-xs text-[#FFC94A]">
              {indianCount} / {franchise.overseasFilled} (max {franchise.maxOverseas})
            </span>
          </div>

          <div className="bg-[#101C32]/80 border border-white/10 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-[10px] font-game text-white/65 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-[#B8F34A]" />
              CAP / UNCAP
            </span>
            <span className="font-numbers font-black text-xs text-white">
              {cappedCount} / {uncappedCount} •{' '}
              {minRequiredRemaining === 0 ? 'Min Met' : `${minRequiredRemaining} left`}
            </span>
          </div>
        </div>

        {/* Role-wise Squad Composition & Missing Balance */}
        <div className="px-3.5 py-2.5 border-b border-white/10 bg-[#051225]/60 space-y-2">
          <span className="font-game font-black text-[10px] uppercase tracking-wider text-white/60 block">
            ROLE COMPOSITION &amp; BALANCE
          </span>
          <div className="grid grid-cols-5 gap-1.5 text-center">
            {[
              { label: 'BAT', val: roleCounts.Batter, color: 'text-[#B8F34A]' },
              { label: 'PACE', val: roleCounts.Bowler, color: 'text-[#FF8138]' },
              { label: 'SPIN', val: roleCounts.Spinner, color: 'text-[#A855F7]' },
              { label: 'ALL', val: roleCounts['All-Rounder'], color: 'text-[#FFC94A]' },
              { label: 'WK', val: roleCounts.Wicketkeeper, color: 'text-[#35C5E8]' },
            ].map((r) => (
              <div
                key={r.label}
                className="bg-[#101C32] border border-white/10 rounded-xl py-1 px-1"
              >
                <span className="text-[9px] font-game font-bold text-white/55 block">
                  {r.label}
                </span>
                <span className={`font-numbers font-black text-sm ${r.color}`}>
                  {r.val}
                </span>
              </div>
            ))}
          </div>

          <p className="text-[10px] font-game text-white/65">
            {missingCoreRoles.length > 0 ? (
              <>
                <span className="text-[#FF8138] font-bold">Missing Balance:</span>{' '}
                {missingCoreRoles.join(', ')}
              </>
            ) : (
              <span className="text-[#B8F34A] font-bold">
                Core roles covered across batting, bowling, spin, and wicketkeeping.
              </span>
            )}
          </p>
        </div>

        {/* Purchased Players List with Filtering & Sorting */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-game font-black text-xs uppercase tracking-wider text-white">
              ROSTER ({filteredList.length}/{purchasedList.length})
            </h3>
            <label className="inline-flex items-center gap-1 text-[10px] font-game text-white/65">
              <ArrowUpDown className="w-3 h-3 text-[#35C5E8]" />
              <select
                aria-label="Sort squad players"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="bg-[#101C32] border border-white/15 rounded-lg px-1.5 py-0.5 text-[10px] font-game text-white cursor-pointer"
              >
                <option value="recent">Recent</option>
                <option value="price_desc">Price High-Low</option>
                <option value="price_asc">Price Low-High</option>
                <option value="role">By Role</option>
              </select>
            </label>
          </div>

          {purchasedList.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {(
                ['ALL', 'Batter', 'Bowler', 'Spinner', 'All-Rounder', 'Wicketkeeper'] as const
              ).map((roleOpt) => (
                <button
                  key={roleOpt}
                  type="button"
                  onClick={() => setRoleFilter(roleOpt)}
                  className={`px-2 py-0.5 rounded-md font-game font-bold text-[9px] uppercase cursor-pointer transition-colors ${
                    roleFilter === roleOpt
                      ? 'bg-[#35C5E8] text-[#071B35]'
                      : 'bg-[#101C32] text-white/60 hover:text-white border border-white/10'
                  }`}
                >
                  {roleOpt === 'All-Rounder'
                    ? 'ALL-RD'
                    : roleOpt === 'Wicketkeeper'
                    ? 'WK'
                    : roleOpt}
                </button>
              ))}
            </div>
          )}

          {purchasedList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#101C32]/50 p-6 text-center">
              <p className="font-game text-xs text-white/65 mb-1">
                No players purchased yet
              </p>
              <p className="text-[11px] text-white/45">
                Players acquired during this auction will appear here with their hammer price.
              </p>
            </div>
          ) : filteredList.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#101C32]/50 p-4 text-center text-xs text-white/60 font-game">
              No {roleFilter} purchases yet.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredList.map(({ player, price }) => (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onInspectPlayer?.(player)}
                  className="w-full text-left p-2.5 rounded-xl bg-[#101C32] border border-white/15 hover:border-[#35C5E8]/60 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-10 rounded-lg bg-[#071B35] border border-white/15 overflow-hidden flex items-center justify-center shrink-0">
                      <CartoonPlayerArt
                        name={player.name}
                        role={player.role}
                        playerCode={player.playerCode}
                        playerTier={player.playerTier}
                        cappedStatus={player.cappedStatus}
                        avatarConfig={player.avatarConfig}
                        accentColor={player.accentColor}
                        size="sm"
                        isOverseas={player.isOverseas}
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="font-game font-black text-xs text-white block truncate">
                        {player.name}
                      </span>
                      <span className="text-[10px] text-white/55 font-game">
                        {player.playerCode ? `${player.playerCode} • ` : ''}
                        {player.role} • {player.nationality}
                      </span>
                    </div>
                  </div>
                  <span className="font-numbers font-black text-xs text-[#B8F34A] shrink-0">
                    {formatCrores(price)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
