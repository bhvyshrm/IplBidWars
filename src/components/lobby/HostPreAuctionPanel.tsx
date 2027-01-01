'use client';

import React from 'react';
import {
  CheckCircle2,
  Crown,
  Layers,
  Loader2,
  Play,
  Shield,
  Users,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { FRANCHISE_CATALOG, getFranchiseById } from '@/lib/franchises';
import { getSetMeta, isRulesVersionCurrent } from '@/lib/auction-rules';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { SetOverviewSummary } from '@/lib/set-overview';

interface HostPreAuctionPanelProps {
  room: PublicRoomSnapshot;
  eligiblePlayerCount: number | null;
  firstSetSummary?: SetOverviewSummary;
  canStartAuction: boolean;
  startDisabledReason: string | null;
  isStartingAuction: boolean;
  onStartAuction: () => void;
}

export function HostPreAuctionPanel({
  room,
  eligiblePlayerCount,
  firstSetSummary,
  canStartAuction,
  startDisabledReason,
  isStartingAuction,
  onStartAuction,
}: HostPreAuctionPanelProps) {
  const totalCount = room.participants.length;
  const claimedIds = new Set(
    room.participants.map((p) => p.selectedFranchise).filter(Boolean) as string[]
  );
  const availableFranchises = FRANCHISE_CATALOG.filter(
    (f) => !claimedIds.has(f.id)
  );
  const readyCount = room.participants.filter((p) => p.isReady).length;
  const acknowledgedCount = room.participants.filter(
    (p) =>
      p.rulesAcknowledged &&
      isRulesVersionCurrent(p.acknowledgedRulesVersion, room.rulesVersion)
  ).length;
  const pendingRulesNames = room.participants
    .filter(
      (p) =>
        !p.rulesAcknowledged ||
        !isRulesVersionCurrent(p.acknowledgedRulesVersion, room.rulesVersion)
    )
    .map((p) => p.displayName);
  const selectedFranchisesCount = room.participants.filter(
    (p) => Boolean(p.selectedFranchise)
  ).length;
  const allValidUsernames = room.participants.every(
    (p) => p.displayName.trim().length >= 2
  );
  const uniqueFranchises =
    claimedIds.size === totalCount && selectedFranchisesCount === totalCount;

  const setAMeta = getSetMeta('A');
  const firstSetName = firstSetSummary?.name ?? setAMeta?.name ?? 'Set A — Indian Batters';
  const firstSetCount = firstSetSummary?.totalPlayers ?? setAMeta?.requiredCount ?? 35;

  const checks = [
    {
      label: `Minimum 2 participants joined (${totalCount}/${room.maxParticipants})`,
      ok: totalCount >= 2 && totalCount <= room.maxParticipants,
    },
    {
      label: 'Every participant has a valid username',
      ok: allValidUsernames,
    },
    {
      label: `Unique franchise selected (${selectedFranchisesCount}/${totalCount})`,
      ok: uniqueFranchises && totalCount > 0,
    },
    {
      label: `Rules acknowledged (${acknowledgedCount}/${totalCount})`,
      ok: totalCount > 0 && acknowledgedCount === totalCount,
    },
    {
      label: `All participants ready (${readyCount}/${totalCount})`,
      ok: totalCount > 0 && readyCount === totalCount,
    },
  ];

  return (
    <section
      aria-label="Host Pre-Auction Control Panel"
      data-testid="host-pre-auction-panel"
      className="game-card-elevated p-5 sm:p-6 border-2 border-[#FFC94A]/50 bg-[#071B35]/95 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Crown className="w-4 h-4 text-[#FFC94A]" />
            <span className="font-game text-xs font-black uppercase tracking-widest text-[#FFC94A]">
              HOST PRE-AUCTION CONTROL PANEL
            </span>
          </div>
          <h3 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide leading-none">
            PRE-FLIGHT LAUNCH DASHBOARD
          </h3>
        </div>

        <div className="flex items-center gap-2 bg-[#101C32] border border-white/15 rounded-xl px-3.5 py-2">
          <span className="text-[10px] font-game uppercase text-white/55">
            ROOM CODE
          </span>
          <span className="font-numbers font-black text-base text-[#FFC94A] tracking-wider">
            #{room.code}
          </span>
        </div>
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#101C32] border border-white/12 rounded-xl p-3">
          <span className="text-[10px] font-game uppercase text-white/55 flex items-center gap-1">
            <Users className="w-3 h-3 text-[#35C5E8]" />
            PARTICIPANTS
          </span>
          <span className="font-numbers font-black text-xl text-white mt-1 block">
            {totalCount} / {room.maxParticipants}
          </span>
        </div>

        <div className="bg-[#101C32] border border-white/12 rounded-xl p-3">
          <span className="text-[10px] font-game uppercase text-white/55 flex items-center gap-1">
            <Shield className="w-3 h-3 text-[#FFC94A]" />
            TEAMS SELECTED
          </span>
          <span className="font-numbers font-black text-xl text-[#FFC94A] mt-1 block">
            {selectedFranchisesCount} / {totalCount}
          </span>
        </div>

        <div className="bg-[#101C32] border border-white/12 rounded-xl p-3">
          <span className="text-[10px] font-game uppercase text-white/55 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-[#B8F34A]" />
            RULES ACKED
          </span>
          <span className="font-numbers font-black text-xl text-[#B8F34A] mt-1 block">
            {acknowledgedCount} / {totalCount}
          </span>
        </div>

        <div className="bg-[#101C32] border border-white/12 rounded-xl p-3">
          <span className="text-[10px] font-game uppercase text-white/55 flex items-center gap-1">
            <Layers className="w-3 h-3 text-[#35C5E8]" />
            PLAYER POOL
          </span>
          <span className="font-numbers font-black text-xl text-[#35C5E8] mt-1 block">
            {eligiblePlayerCount ?? 300} Players
          </span>
        </div>
      </div>

      {/* First Auction Set + Available Franchises */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#101C32]/90 border border-white/12 rounded-2xl p-4 space-y-2">
          <span className="text-[10px] font-game font-black uppercase tracking-wider text-[#35C5E8] block">
            FIRST AUCTION SET DETAILS
          </span>
          <div className="font-game font-black text-sm text-white">
            {firstSetName}
          </div>
          <p className="text-xs font-game text-white/70">
            <strong className="text-[#FFC94A] font-numbers">
              {firstSetCount} Players
            </strong>{' '}
            • Sequential catalog order on start • Base prices ₹50 L, ₹1 Cr, ₹2 Cr
          </p>
          <p className="text-[11px] font-game text-white/60">
            Sequence: A → B → C → D → E → F → G → H → I → J → K → L → M → N → P (Set O separate)
          </p>
        </div>

        <div className="bg-[#101C32]/90 border border-white/12 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-game font-black uppercase tracking-wider text-white/60">
              AVAILABLE FRANCHISES ({availableFranchises.length})
            </span>
            <span className="text-[10px] font-numbers font-bold text-[#B8F34A]">
              ₹{room.purse} Cr Each
            </span>
          </div>
          {availableFranchises.length === 0 ? (
            <p className="text-xs font-game text-[#B8F34A]">
              All 10 franchises have been claimed!
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {availableFranchises.map((f) => (
                <span
                  key={f.id}
                  className="px-2 py-0.5 rounded-md text-[10px] font-game font-black border"
                  style={{
                    backgroundColor: f.primaryColor,
                    borderColor: f.secondaryColor,
                    color: f.textColor,
                  }}
                >
                  {f.shortName}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Participant Readiness Summary */}
      <div className="bg-[#101C32]/90 border border-white/12 rounded-2xl p-4">
        <span className="text-[10px] font-game font-black uppercase tracking-wider text-white/60 block mb-2.5">
          PARTICIPANT READINESS &amp; TEAM ASSIGNMENTS
        </span>
        <div className="flex flex-wrap gap-2">
          {room.participants.map((p) => {
            const f = getFranchiseById(p.selectedFranchise);
            const acked =
              p.rulesAcknowledged &&
              isRulesVersionCurrent(p.acknowledgedRulesVersion, room.rulesVersion);
            return (
              <div
                key={p.id}
                className="px-3 py-1.5 rounded-xl bg-[#071B35] border border-white/15 flex items-center gap-2 text-xs font-game"
              >
                <span className="font-black text-white">{p.displayName}</span>
                {f ? (
                  <span
                    className="px-1.5 py-0.2 rounded text-[10px] font-black"
                    style={{
                      backgroundColor: f.primaryColor,
                      color: f.textColor,
                    }}
                  >
                    {f.shortName}
                  </span>
                ) : (
                  <span className="text-[10px] text-[#FF8138]">No Team</span>
                )}
                <span
                  className={`text-[10px] font-bold ${
                    acked ? 'text-[#35C5E8]' : 'text-[#FF8138]'
                  }`}
                >
                  {acked ? 'Rules ✓' : 'Rules Pending'}
                </span>
                <span
                  className={`text-[10px] font-black ${
                    p.isReady ? 'text-[#B8F34A]' : 'text-white/45'
                  }`}
                >
                  {p.isReady ? 'READY' : 'WAITING'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pre-Start Requirements Checklist + Start Button */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2 border-t border-white/10">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-game">
          {checks.map((c) => (
            <div
              key={c.label}
              className={`flex items-center gap-1.5 ${
                c.ok ? 'text-[#B8F34A]' : 'text-white/60'
              }`}
            >
              {c.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 shrink-0 text-[#FF8138]" />
              )}
              <span>{c.label}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-stretch sm:items-end shrink-0">
          <button
            type="button"
            disabled={!canStartAuction || isStartingAuction}
            onClick={onStartAuction}
            data-testid="host-start-auction-btn"
            className={`arcade-btn min-h-[56px] py-4 px-8 text-sm sm:text-base flex items-center justify-center gap-2.5 tracking-wider ${
              canStartAuction && !isStartingAuction
                ? 'arcade-btn-green cursor-pointer shadow-[0_6px_0_#5E9911,0_12px_25px_rgba(184,243,74,0.4)]'
                : 'bg-white/10 text-white/40 border-white/10 cursor-not-allowed shadow-none'
            }`}
          >
            {isStartingAuction ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Play className="w-5 h-5 text-[#071B35]" />
            )}
            <span>
              {isStartingAuction ? 'INITIALIZING AUCTION...' : 'START AUCTION'}
            </span>
          </button>
          {startDisabledReason && (
            <span className="text-[11px] font-game text-[#FF8138] mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{startDisabledReason}</span>
            </span>
          )}
          {pendingRulesNames.length > 0 && (
            <span className="text-[10px] font-game text-white/65 mt-1">
              Pending rules acknowledgement: <strong className="text-[#FF8138]">{pendingRulesNames.join(', ')}</strong>
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
