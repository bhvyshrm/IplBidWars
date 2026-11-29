'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Layers,
  RefreshCw,
  AlertCircle,
  Eye,
  Users,
} from 'lucide-react';
import { SetOverviewCard } from '@/components/sets/SetOverviewCard';
import { SetDetailPreview } from '@/components/sets/SetDetailPreview';
import { SetOUnsoldSection } from '@/components/sets/SetOUnsoldSection';
import { EnterSetConfirmModal } from '@/components/sets/EnterSetConfirmModal';
import { PlayerProfileModal } from '@/components/auction/PlayerProfileModal';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { getSetNavigation, type SetOEntryWithAvatar, type SetOUnsoldSummary, type SetOverviewPlayer, type SetOverviewSummary } from '@/lib/set-overview';
import type { Player } from '@/lib/types';

interface SetOverviewBrowserProps {
  sets: SetOverviewSummary[];
  playersBySet: Record<string, SetOverviewPlayer[]>;
  setO: SetOUnsoldSummary;
  franchises?: AuctionFranchiseState[];
  mode: 'standalone' | 'lobby' | 'live' | 'demo';
  isHost: boolean;
  isLoading?: boolean;
  error?: string | null;
  isSubmittingEnter?: boolean;
  enterDisabledReason?: string | null;
  enterButtonLabel?: string;
  initialSelectedSetCode?: string | null;
  onRetry?: () => void;
  onEnterSet: (setCode: string) => void | Promise<void>;
}

function toModalPlayer(p: SetOverviewPlayer): Player {
  return {
    id: p.id,
    playerCode: p.playerCode,
    name: p.name,
    setCode: p.setCode,
    setCategory: p.setCategory,
    playerTier: p.playerTier,
    role: p.role,
    subRole: p.bowlingStyle
      ? `${p.battingStyle} • ${p.bowlingStyle}`
      : p.battingStyle,
    nationality: p.nationality,
    isOverseas: p.isOverseas,
    battingStyle: p.battingStyle,
    bowlingStyle: p.bowlingStyle,
    cappedStatus: p.cappedStatus,
    isCapped: p.isCapped,
    basePrice: p.basePrice,
    basePriceInr: p.basePriceInr,
    priceTier: p.priceTier,
    pricingReason: p.pricingReason,
    avatarId: p.avatarId,
    avatarConfig: p.avatarConfig,
    status: p.status,
    soldPrice: p.soldPrice,
    soldToFranchiseId: p.soldToFranchiseId,
    stats: p.stats,
    previousFranchise: p.previousFranchise,
    accentColor: p.accentColor,
  };
}

export function SetOverviewBrowser({
  sets,
  playersBySet,
  setO,
  franchises = [],
  mode,
  isHost,
  isLoading = false,
  error = null,
  isSubmittingEnter = false,
  enterDisabledReason = null,
  enterButtonLabel = 'Enter This Set',
  initialSelectedSetCode = null,
  onRetry,
  onEnterSet,
}: SetOverviewBrowserProps) {
  const [selectedSetCode, setSelectedSetCode] = useState<string | null>(
    initialSelectedSetCode
  );
  const [confirmEnterSet, setConfirmEnterSet] =
    useState<SetOverviewSummary | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<SetOverviewPlayer | null>(
    null
  );

  useEffect(() => {
    setSelectedSetCode(initialSelectedSetCode ?? null);
  }, [initialSelectedSetCode]);

  const selectedSet = useMemo(
    () =>
      selectedSetCode
        ? sets.find((s) => s.code === selectedSetCode) ?? null
        : null,
    [selectedSetCode, sets]
  );

  const totalPlayersAcrossSets = useMemo(
    () => sets.reduce((sum, s) => sum + s.totalPlayers, 0),
    [sets]
  );
  const totalSoldAcrossSets = useMemo(
    () => sets.reduce((sum, s) => sum + s.soldPlayers, 0),
    [sets]
  );

  const allPlayersMap = useMemo(() => {
    const map = new Map<string, SetOverviewPlayer>();
    for (const list of Object.values(playersBySet)) {
      for (const p of list) map.set(p.id, p);
    }
    return map;
  }, [playersBySet]);

  if (isLoading) {
    return (
      <div className="game-card p-10 flex flex-col items-center justify-center gap-3 text-center">
        <RefreshCw className="w-8 h-8 text-[#35C5E8] animate-spin" />
        <span className="font-game text-xs sm:text-sm uppercase tracking-wider text-white/75">
          Loading official auction sets from database...
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="game-card p-8 text-center border-2 border-[#FF5D68]/50">
        <AlertCircle className="w-10 h-10 text-[#FF5D68] mx-auto mb-2" />
        <h3 className="font-display text-2xl uppercase text-white mb-1">
          Unable to Load Auction Sets
        </h3>
        <p className="text-xs text-white/70 mb-4">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="arcade-btn arcade-btn-blue px-4 py-2 text-xs"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (sets.length === 0 || totalPlayersAcrossSets === 0) {
    return (
      <div className="game-card p-8 text-center border border-white/15">
        <Users className="w-10 h-10 text-white/35 mx-auto mb-2" />
        <h3 className="font-display text-2xl uppercase text-white mb-1">
          No Auction Sets Available
        </h3>
        <p className="text-xs text-white/65">
          No eligible players were found in the database for auction sets.
        </p>
      </div>
    );
  }

  const inspectedSoldFranchise = inspectedPlayer?.soldToFranchiseId
    ? franchises.find((f) => f.id === inspectedPlayer.soldToFranchiseId)
    : undefined;

  const handleInspectSetOEntry = (entry: SetOEntryWithAvatar) => {
    const matched = allPlayersMap.get(entry.playerId);
    if (matched) {
      setInspectedPlayer(matched);
      return;
    }
    setInspectedPlayer({
      id: entry.playerId,
      playerCode: entry.playerCode,
      name: entry.playerName,
      setCode: entry.originalSet,
      setCategory: `Set ${entry.originalSet}`,
      playerTier: entry.isOverseas ? 'Overseas' : 'Indian',
      role: entry.primaryRole as SetOverviewPlayer['role'],
      nationality: entry.nationality,
      isOverseas: entry.isOverseas,
      battingStyle: 'Right-hand',
      bowlingStyle: null,
      cappedStatus: entry.cappedStatus,
      isCapped: entry.cappedStatus === 'Capped',
      basePrice: entry.basePrice,
      basePriceInr: entry.basePriceInr,
      priceTier: entry.basePrice >= 2 ? 'Premium' : entry.basePrice >= 1 ? 'Established' : 'Emerging',
      pricingReason: entry.auctionRemarks,
      avatarId: entry.avatarConfig?.avatarId ?? entry.playerCode,
      avatarConfig: entry.avatarConfig,
      status: 'UNSOLD',
      accentColor: '#FF5D68',
    });
  };

  return (
    <div className="space-y-5">
      {selectedSet ? (
        <SetDetailPreview
          set={selectedSet}
          players={playersBySet[selectedSet.code] ?? []}
          navigation={getSetNavigation(selectedSet.code)}
          franchises={franchises}
          canEnterSet={mode === 'standalone' || mode === 'demo' || isHost}
          enterLabel={enterButtonLabel}
          onNavigateSet={(nextCode) => setSelectedSetCode(nextCode)}
          onBackToAll={() => setSelectedSetCode(null)}
          onRequestEnterSet={(setToEnter) => setConfirmEnterSet(setToEnter)}
          onInspectPlayer={(p) => setInspectedPlayer(p)}
        />
      ) : (
        <>
          {/* Sequence & Summary Banner */}
          <div className="game-card p-3.5 sm:p-4 border border-[#35C5E8]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#B8F34A]" />
                <h2 className="font-game font-black text-xs sm:text-sm uppercase tracking-wider text-white">
                  AUCTION SETS OVERVIEW (A → P)
                </h2>
              </div>
              <p className="text-[11px] font-game text-white/65 mt-0.5 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#35C5E8] shrink-0" />
                <span>
                  Preview any set&apos;s players and base prices freely without starting or altering the auction.
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 text-xs font-game">
              <span className="px-2.5 py-1 rounded-xl bg-[#071B35] border border-white/15 text-white/80">
                Sets: <strong className="font-numbers text-[#FFC94A]">{sets.length}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-[#071B35] border border-white/15 text-white/80">
                Pool: <strong className="font-numbers text-[#35C5E8]">{totalPlayersAcrossSets}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-[#071B35] border border-white/15 text-white/80">
                Sold: <strong className="font-numbers text-[#B8F34A]">{totalSoldAcrossSets}</strong>
              </span>
            </div>
          </div>

          {/* 15 Main Auction Sets Grid in Official Sequence A -> P */}
          <div
            data-testid="main-sets-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3"
          >
            {sets.map((set) => (
              <SetOverviewCard
                key={set.code}
                set={set}
                isSelected={selectedSetCode === set.code}
                onSelect={(code) => setSelectedSetCode(code)}
              />
            ))}
          </div>

          {/* Separate Set O — Unsold Players Section */}
          <SetOUnsoldSection
            setO={setO}
            onInspectEntry={handleInspectSetOEntry}
          />
        </>
      )}

      {/* Enter Set Confirmation Modal */}
      <EnterSetConfirmModal
        isOpen={Boolean(confirmEnterSet)}
        set={confirmEnterSet}
        mode={mode}
        isHost={isHost}
        isSubmitting={isSubmittingEnter}
        disabledReason={enterDisabledReason}
        onClose={() => setConfirmEnterSet(null)}
        onConfirmEnter={async (setCode) => {
          await onEnterSet(setCode);
          setConfirmEnterSet(null);
        }}
      />

      {/* Player Details Modal */}
      <PlayerProfileModal
        player={inspectedPlayer ? toModalPlayer(inspectedPlayer) : null}
        lotStatus={inspectedPlayer?.status}
        soldPrice={inspectedPlayer?.soldPrice}
        soldToFranchise={inspectedSoldFranchise}
        isOpen={Boolean(inspectedPlayer)}
        onClose={() => setInspectedPlayer(null)}
      />
    </div>
  );
}
