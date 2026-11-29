'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Play,
  Layers,
  Globe,
  Award,
  Search,
  Lock,
  CheckCircle2,
  Flame,
  Clock,
  ArrowUpDown,
  Users,
  Filter,
  RotateCcw,
} from 'lucide-react';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import type { SetNavigationLinks } from '@/lib/auction-rules';
import {
  filterSetPlayers,
  type SetOverviewPlayer,
  type SetOverviewSummary,
  type SetSortOption,
  type SetStatusFilterOption,
} from '@/lib/set-overview';
import { formatCrores } from '@/lib/utils';

interface SetDetailPreviewProps {
  set: SetOverviewSummary;
  players: SetOverviewPlayer[];
  navigation: SetNavigationLinks;
  franchises?: AuctionFranchiseState[];
  canEnterSet: boolean;
  enterLabel?: string;
  onNavigateSet: (setCode: string) => void;
  onBackToAll: () => void;
  onRequestEnterSet: (set: SetOverviewSummary) => void;
  onInspectPlayer: (player: SetOverviewPlayer) => void;
}

export function SetDetailPreview({
  set,
  players,
  navigation,
  franchises = [],
  canEnterSet,
  enterLabel = 'Enter This Set',
  onNavigateSet,
  onBackToAll,
  onRequestEnterSet,
  onInspectPlayer,
}: SetDetailPreviewProps) {
  const [sortOption, setSortOption] = useState<SetSortOption>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [nationalityFilter, setNationalityFilter] = useState<string>('ALL');
  const [priceTierFilter, setPriceTierFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<SetStatusFilterOption>('ALL');

  const franchiseById = useMemo(
    () => new Map(franchises.map((f) => [f.id, f])),
    [franchises]
  );

  const availableRoles = useMemo(() => {
    const unique = new Set(players.map((p) => p.role));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [players]);

  const availableNationalities = useMemo(() => {
    const unique = new Set(players.map((p) => p.nationality));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [players]);

  const availablePriceTiers = useMemo(() => {
    const order = ['Premium', 'Established', 'Emerging'];
    const unique = Array.from(new Set(players.map((p) => p.priceTier).filter(Boolean)));
    return unique.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [players]);

  const hasOverseasPlayers = useMemo(
    () => players.some((p) => p.isOverseas),
    [players]
  );

  const displayedPlayers = useMemo(
    () =>
      filterSetPlayers(players, {
        search: searchQuery,
        role: roleFilter,
        nationality: nationalityFilter,
        priceTier: priceTierFilter,
        status: statusFilter,
        sortOption,
      }),
    [
      players,
      searchQuery,
      roleFilter,
      nationalityFilter,
      priceTierFilter,
      statusFilter,
      sortOption,
    ]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    roleFilter !== 'ALL' ||
    nationalityFilter !== 'ALL' ||
    priceTierFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setRoleFilter('ALL');
    setNationalityFilter('ALL');
    setPriceTierFilter('ALL');
    setStatusFilter('ALL');
  };

  const isCompleted = set.status === 'Completed';
  const processed = set.soldPlayers + set.unsoldPlayers;
  const progressPct =
    set.totalPlayers > 0 ? Math.round((processed / set.totalPlayers) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Top Navigation & Preview Controls */}
      <div className="game-card p-3 sm:p-4 border border-[#35C5E8]/40 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToAll}
            className="arcade-btn arcade-btn-dark px-3 py-2 text-xs flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All Sets</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!navigation.previousSetCode}
              onClick={() =>
                navigation.previousSetCode &&
                onNavigateSet(navigation.previousSetCode)
              }
              data-testid="prev-set-btn"
              className="arcade-btn arcade-btn-dark px-3 py-2 text-xs flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>
                {navigation.previousSetCode
                  ? `Previous Set (${navigation.previousSetCode})`
                  : 'Previous Set'}
              </span>
            </button>

            <button
              type="button"
              disabled={!navigation.nextSetCode}
              onClick={() =>
                navigation.nextSetCode && onNavigateSet(navigation.nextSetCode)
              }
              data-testid="next-set-btn"
              className="arcade-btn arcade-btn-dark px-3 py-2 text-xs flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <span>
                {navigation.nextSetCode
                  ? `Next Set (${navigation.nextSetCode})`
                  : 'Next Set'}
              </span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {navigation.index >= 0 && (
            <span className="hidden md:inline-block text-[11px] font-numbers font-bold text-white/60">
              Set {navigation.index + 1} of {navigation.total}
            </span>
          )}

          <button
            type="button"
            onClick={() => onRequestEnterSet(set)}
            data-testid="enter-set-btn"
            className={`arcade-btn px-4 py-2 text-xs sm:text-sm flex items-center gap-1.5 ${
              isCompleted
                ? 'arcade-btn-dark border-white/25 text-white/70'
                : canEnterSet
                ? 'arcade-btn-green'
                : 'arcade-btn-blue'
            }`}
          >
            {isCompleted ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>{isCompleted ? 'Completed (Read-Only)' : enterLabel}</span>
          </button>
        </div>
      </div>

      {/* Set Information Header Panel */}
      <div className="game-card-elevated p-4 sm:p-5 border-2 border-[#35C5E8]/45">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="font-display text-2xl px-2.5 py-0.5 rounded-lg bg-[#071B35] border border-[#FFC94A]/50 text-[#FFC94A]">
                SET {set.code}
              </span>
              <span className="text-[11px] font-game font-black uppercase px-2.5 py-0.5 rounded-full bg-[#35C5E8]/15 text-[#35C5E8] border border-[#35C5E8]/40">
                {set.playerTier} Tier
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-game font-black uppercase px-2.5 py-0.5 rounded-full border ${
                  set.status === 'Completed'
                    ? 'bg-[#B8F34A]/20 text-[#B8F34A] border-[#B8F34A]/50'
                    : set.status === 'In Progress'
                    ? 'bg-[#FF8138]/20 text-[#FF8138] border-[#FF8138]/50'
                    : 'bg-white/10 text-white/80 border-white/25'
                }`}
              >
                {set.status === 'Completed' ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : set.status === 'In Progress' ? (
                  <Flame className="w-3 h-3" />
                ) : (
                  <Clock className="w-3 h-3" />
                )}
                {set.status}
              </span>
              {set.isCurrentSet && (
                <span className="text-[10px] font-game font-black uppercase px-2 py-0.5 rounded bg-[#B8F34A] text-[#071B35]">
                  CURRENT ACTIVE SET
                </span>
              )}
            </div>

            <h2 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide leading-tight">
              {set.name}
            </h2>
            <p className="text-xs font-game text-white/70 mt-0.5 flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-[#35C5E8]" />
                Category: <strong className="text-white">{set.category}</strong>
              </span>
              <span>•</span>
              <span>
                Total Players:{' '}
                <strong className="font-numbers text-[#FFC94A]">
                  {set.totalPlayers}
                </strong>
              </span>
            </p>
          </div>

          {/* Base-Price Distribution + Progress */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
            <div className="bg-[#071B35] border border-[#FFC94A]/35 rounded-xl px-3 py-2 text-center">
              <span className="text-[9px] font-game uppercase text-white/55 block">
                ₹2 Cr Tier
              </span>
              <span className="font-numbers font-black text-base text-[#FFC94A]">
                {set.basePriceDistribution.price2Cr}
              </span>
            </div>
            <div className="bg-[#071B35] border border-[#35C5E8]/35 rounded-xl px-3 py-2 text-center">
              <span className="text-[9px] font-game uppercase text-white/55 block">
                ₹1 Cr Tier
              </span>
              <span className="font-numbers font-black text-base text-[#35C5E8]">
                {set.basePriceDistribution.price1Cr}
              </span>
            </div>
            <div className="bg-[#071B35] border border-[#B8F34A]/35 rounded-xl px-3 py-2 text-center">
              <span className="text-[9px] font-game uppercase text-white/55 block">
                ₹50 L Tier
              </span>
              <span className="font-numbers font-black text-base text-[#B8F34A]">
                {set.basePriceDistribution.price50L}
              </span>
            </div>
            <div className="bg-[#071B35] border border-white/15 rounded-xl px-3 py-2 text-center">
              <span className="text-[9px] font-game uppercase text-white/55 block">
                Progress
              </span>
              <span className="font-numbers font-black text-base text-white">
                {processed}/{set.totalPlayers}
              </span>
            </div>
          </div>
        </div>

        {/* Live Progress Strip */}
        <div className="mt-4 pt-3 border-t border-white/10 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-game">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-white/75">
                Total:{' '}
                <strong className="font-numbers text-white">
                  {set.totalPlayers}
                </strong>
              </span>
              <span className="text-white/75">
                Sold:{' '}
                <strong className="font-numbers text-[#B8F34A]">
                  {set.soldPlayers}
                </strong>
              </span>
              <span className="text-white/75">
                Unsold:{' '}
                <strong className="font-numbers text-[#FF5D68]">
                  {set.unsoldPlayers}
                </strong>
              </span>
              <span className="text-white/75">
                Remaining:{' '}
                <strong className="font-numbers text-[#35C5E8]">
                  {set.pendingPlayers}
                </strong>
              </span>
            </div>
            <span className="text-[11px] font-numbers font-bold text-white/60">
              {progressPct}% Processed
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#071B35] overflow-hidden border border-white/10">
            <div
              className="h-full bg-gradient-to-r from-[#35C5E8] to-[#B8F34A] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {isCompleted && (
            <div className="text-[11px] font-game text-[#B8F34A] flex items-center gap-1.5 pt-1">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                This set is completed. Inspect sold &amp; unsold players below in read-only mode.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated "Players in This Set" Overview & Filters */}
      <section aria-label="Players in This Set" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#B8F34A]" />
            <h3 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide leading-none">
              Players in This Set
            </h3>
            <span className="px-2 py-0.5 rounded-lg bg-[#071B35] border border-white/15 text-[11px] font-numbers font-black text-[#35C5E8]">
              {displayedPlayers.length} / {players.length}
            </span>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-[11px] font-game font-bold text-[#FFC94A] hover:text-white px-2.5 py-1 rounded-lg bg-[#071B35] border border-[#FFC94A]/35 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* Search & Multi-Facet Filters */}
        <div className="game-card p-3 border border-white/12 space-y-2.5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search players by name"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search players in Set ${set.code} by name or ID...`}
                className="w-full bg-[#071B35] border border-white/20 rounded-xl pl-10 pr-3 py-2 text-xs font-game text-white placeholder:text-white/40 outline-none focus:border-[#35C5E8]"
              />
            </div>

            <label className="flex items-center gap-1.5 bg-[#071B35] border border-white/20 rounded-xl px-2.5 py-2 text-xs font-game text-white/80 shrink-0">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#FFC94A]" />
              <select
                aria-label="Sort players in set"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SetSortOption)}
                className="bg-transparent text-xs font-game font-bold text-white outline-none cursor-pointer"
              >
                <option value="catalog" className="bg-[#071B35]">
                  Official Catalog Order
                </option>
                <option value="price_desc" className="bg-[#071B35]">
                  Base Price: High → Low
                </option>
                <option value="price_asc" className="bg-[#071B35]">
                  Base Price: Low → High
                </option>
                <option value="name_asc" className="bg-[#071B35]">
                  Player Name: A–Z
                </option>
                <option value="status" className="bg-[#071B35]">
                  Auction Status
                </option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {/* Role Filter */}
            <label className="flex items-center gap-1.5 bg-[#071B35] border border-white/15 rounded-xl px-2.5 py-1.5 text-xs font-game text-white/75">
              <Filter className="w-3 h-3 text-[#35C5E8] shrink-0" />
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full bg-transparent text-[11px] font-game font-bold text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-[#071B35]">
                  All Roles
                </option>
                {availableRoles.map((role) => (
                  <option key={role} value={role} className="bg-[#071B35]">
                    {role}
                  </option>
                ))}
              </select>
            </label>

            {/* Nationality Filter */}
            <label className="flex items-center gap-1.5 bg-[#071B35] border border-white/15 rounded-xl px-2.5 py-1.5 text-xs font-game text-white/75">
              <Globe className="w-3 h-3 text-[#FFC94A] shrink-0" />
              <select
                aria-label="Filter by nationality"
                value={nationalityFilter}
                onChange={(e) => setNationalityFilter(e.target.value)}
                className="w-full bg-transparent text-[11px] font-game font-bold text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-[#071B35]">
                  All Nationalities
                </option>
                {hasOverseasPlayers && (
                  <option value="OVERSEAS" className="bg-[#071B35]">
                    Overseas (All)
                  </option>
                )}
                {availableNationalities.map((nat) => (
                  <option key={nat} value={nat} className="bg-[#071B35]">
                    {nat}
                  </option>
                ))}
              </select>
            </label>

            {/* Price Tier Filter */}
            <label className="flex items-center gap-1.5 bg-[#071B35] border border-white/15 rounded-xl px-2.5 py-1.5 text-xs font-game text-white/75">
              <Award className="w-3 h-3 text-[#B8F34A] shrink-0" />
              <select
                aria-label="Filter by price tier"
                value={priceTierFilter}
                onChange={(e) => setPriceTierFilter(e.target.value)}
                className="w-full bg-transparent text-[11px] font-game font-bold text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-[#071B35]">
                  All Price Tiers
                </option>
                {availablePriceTiers.map((tier) => (
                  <option key={tier} value={tier} className="bg-[#071B35]">
                    {tier}
                  </option>
                ))}
              </select>
            </label>

            {/* Player Status Filter */}
            <label className="flex items-center gap-1.5 bg-[#071B35] border border-white/15 rounded-xl px-2.5 py-1.5 text-xs font-game text-white/75">
              <Clock className="w-3 h-3 text-[#FF8138] shrink-0" />
              <select
                aria-label="Filter by player status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as SetStatusFilterOption)
                }
                className="w-full bg-transparent text-[11px] font-game font-bold text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-[#071B35]">
                  All Statuses
                </option>
                <option value="UPCOMING" className="bg-[#071B35]">
                  Upcoming
                </option>
                <option value="IN_AUCTION" className="bg-[#071B35]">
                  Currently Bidding
                </option>
                <option value="SOLD" className="bg-[#071B35]">
                  Sold
                </option>
                <option value="UNSOLD" className="bg-[#071B35]">
                  Unsold
                </option>
              </select>
            </label>
          </div>
        </div>

        {/* Scrollable Player Preview Grid */}
        {displayedPlayers.length === 0 ? (
          <div className="game-card p-8 text-center border border-white/15 text-xs font-game text-white/60">
            No players match the current filter in Set {set.code}.
          </div>
        ) : (
          <div
            data-testid="players-in-set-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[56vh] overflow-y-auto pr-1"
          >
            {displayedPlayers.map((player) => {
              const soldFranchise = player.soldToFranchiseId
                ? franchiseById.get(player.soldToFranchiseId)
                : undefined;
              const statusLabel =
                player.status === 'IN_AUCTION'
                  ? 'Currently Bidding'
                  : player.status === 'SOLD'
                  ? 'Sold'
                  : player.status === 'UNSOLD'
                  ? 'Unsold'
                  : 'Upcoming';

              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onInspectPlayer(player)}
                  data-testid={`set-player-card-${player.playerCode ?? player.id}`}
                  className={`text-left game-card p-3 border-2 transition-all cursor-pointer flex items-center gap-3 ${
                    player.status === 'IN_AUCTION'
                      ? 'border-[#B8F34A] bg-[#133252]'
                      : player.status === 'SOLD'
                      ? 'border-[#B8F34A]/40 bg-[#081A2E]'
                      : player.status === 'UNSOLD'
                      ? 'border-[#FF5D68]/40 bg-[#1B1222]/80'
                      : 'border-white/15 hover:border-[#35C5E8]'
                  }`}
                >
                  <div
                    className="w-14 h-16 rounded-xl border border-white/20 overflow-hidden shrink-0 flex items-center justify-center"
                    style={{
                      background: `linear-gradient(180deg, ${player.accentColor || '#35C5E8'}25 0%, #071B35 100%)`,
                    }}
                  >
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

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5 mb-0.5">
                      <span className="font-numbers font-black text-[10px] uppercase text-[#FFC94A] truncate">
                        {player.playerCode ?? player.id.slice(0, 8)}
                      </span>
                      <span
                        className={`text-[9px] font-game font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
                          player.status === 'SOLD'
                            ? 'bg-[#B8F34A]/20 text-[#B8F34A]'
                            : player.status === 'UNSOLD'
                            ? 'bg-[#FF5D68]/20 text-[#FF5D68]'
                            : player.status === 'IN_AUCTION'
                            ? 'bg-[#35C5E8] text-[#071B35]'
                            : 'bg-white/10 text-white/75'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <h4 className="font-game font-black text-sm text-white truncate leading-tight">
                      {player.name}
                    </h4>

                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-game text-white/70">
                      <span className="text-[#35C5E8] font-bold">{player.role}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-0.5">
                        {player.isOverseas && <Globe className="w-2.5 h-2.5 text-[#FFC94A]" />}
                        {player.nationality}
                      </span>
                      {player.cappedStatus && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Award className="w-2.5 h-2.5 text-[#B8F34A]" />
                            {player.cappedStatus}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1.5 pt-1 border-t border-white/10">
                      <span className="text-[10px] font-game text-white/55 truncate">
                        Base:{' '}
                        <strong className="font-numbers text-[#FFC94A]">
                          {formatCrores(player.basePrice)}
                        </strong>
                        {player.priceTier && (
                          <span className="text-white/45"> • {player.priceTier}</span>
                        )}
                      </span>

                      {player.status === 'SOLD' && player.soldPrice !== undefined && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-numbers font-black text-[#B8F34A] shrink-0">
                          {soldFranchise && (
                            <FranchiseBadge
                              shortName={soldFranchise.shortName}
                              primaryColor={soldFranchise.primaryColor}
                              secondaryColor={soldFranchise.secondaryColor}
                              size="xs"
                            />
                          )}
                          <span>{formatCrores(player.soldPrice)}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
