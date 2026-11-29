'use client';

import React from 'react';
import { CheckCircle2, Clock, Flame, Layers, ChevronRight } from 'lucide-react';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import type { SetOverviewSummary } from '@/lib/set-overview';

interface SetOverviewCardProps {
  set: SetOverviewSummary;
  isSelected?: boolean;
  onSelect: (setCode: string) => void;
}

const TIER_BADGE_STYLES: Record<string, string> = {
  Indian: 'bg-[#35C5E8]/15 text-[#35C5E8] border-[#35C5E8]/40',
  Overseas: 'bg-[#FFC94A]/15 text-[#FFC94A] border-[#FFC94A]/40',
  'Indian A': 'bg-[#B8F34A]/15 text-[#B8F34A] border-[#B8F34A]/40',
};

export function SetOverviewCard({
  set,
  isSelected = false,
  onSelect,
}: SetOverviewCardProps) {
  const processedCount = set.soldPlayers + set.unsoldPlayers;
  const progressPct =
    set.totalPlayers > 0
      ? Math.round((processedCount / set.totalPlayers) * 100)
      : 0;

  const statusConfig =
    set.status === 'Completed'
      ? {
          label: 'Completed',
          cls: 'bg-[#B8F34A]/20 text-[#B8F34A] border-[#B8F34A]/50',
          icon: <CheckCircle2 className="w-3 h-3" />,
        }
      : set.status === 'In Progress'
      ? {
          label: 'In Progress',
          cls: 'bg-[#FF8138]/20 text-[#FF8138] border-[#FF8138]/50',
          icon: <Flame className="w-3 h-3" />,
        }
      : {
          label: 'Upcoming',
          cls: 'bg-[#35C5E8]/15 text-[#35C5E8] border-[#35C5E8]/40',
          icon: <Clock className="w-3 h-3" />,
        };

  const tierClass =
    TIER_BADGE_STYLES[set.playerTier] ??
    'bg-white/10 text-white/80 border-white/20';

  const shortTitle = set.name.replace(/^Set\s+[A-Z]\s+—\s+/i, '');

  return (
    <button
      type="button"
      onClick={() => onSelect(set.code)}
      data-testid={`set-card-${set.code}`}
      className={`group w-full text-left game-card p-3.5 sm:p-4 border-2 transition-all duration-150 cursor-pointer flex flex-col justify-between relative overflow-hidden ${
        set.isCurrentSet || isSelected
          ? 'border-[#B8F34A] bg-gradient-to-b from-[#17365B] to-[#0B1B33] shadow-[0_0_24px_rgba(184,243,74,0.28)]'
          : set.status === 'Completed'
          ? 'border-white/20 bg-[#0A182D]/90 hover:border-[#B8F34A]/60'
          : 'border-[#35C5E8]/25 hover:border-[#35C5E8] hover:-translate-y-0.5'
      }`}
    >
      {/* Top highlight bar */}
      <div
        className={`absolute top-0 left-0 right-0 h-1 ${
          set.isCurrentSet
            ? 'bg-[#B8F34A]'
            : set.status === 'Completed'
            ? 'bg-[#B8F34A]/70'
            : set.status === 'In Progress'
            ? 'bg-[#FF8138]'
            : 'bg-[#35C5E8]/60'
        }`}
      />

      <div>
        {/* Header: Set Code + Status */}
        <div className="flex items-center justify-between gap-2 mb-2 mt-0.5">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-xl sm:text-2xl leading-none px-2 py-0.5 rounded-lg bg-[#071B35] border border-[#FFC94A]/45 text-[#FFC94A] tracking-wide">
              SET {set.code}
            </span>
            {set.isCurrentSet && (
              <span className="font-game font-black text-[9px] uppercase px-1.5 py-0.5 rounded bg-[#B8F34A] text-[#071B35]">
                LIVE
              </span>
            )}
          </div>

          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-game font-black uppercase ${statusConfig.cls}`}
          >
            {statusConfig.icon}
            <span>{statusConfig.label}</span>
          </span>
        </div>

        {/* Set Name & Category */}
        <h3 className="font-game font-black text-sm sm:text-base text-white leading-snug group-hover:text-[#B8F34A] transition-colors truncate">
          {shortTitle}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5 mt-1 mb-2.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-game text-white/65">
            <Layers className="w-3 h-3 text-[#35C5E8]" />
            {set.category}
          </span>
          <span
            className={`text-[9px] font-game font-black uppercase px-1.5 py-0.5 rounded border ${tierClass}`}
          >
            {set.playerTier}
          </span>
        </div>

        {/* Counts Grid */}
        <div className="grid grid-cols-3 gap-1.5 text-center bg-[#071B35]/90 border border-white/10 rounded-xl p-2 mb-2.5">
          <div>
            <span className="text-[9px] font-game uppercase text-white/50 block">
              Total
            </span>
            <span className="font-numbers font-black text-sm text-white">
              {set.totalPlayers}
            </span>
          </div>
          <div>
            <span className="text-[9px] font-game uppercase text-white/50 block">
              Sold
            </span>
            <span className="font-numbers font-black text-sm text-[#B8F34A]">
              {set.soldPlayers}
            </span>
          </div>
          <div>
            <span className="text-[9px] font-game uppercase text-white/50 block">
              Left
            </span>
            <span className="font-numbers font-black text-sm text-[#35C5E8]">
              {set.pendingPlayers}
            </span>
          </div>
        </div>

        {set.unsoldPlayers > 0 && (
          <div className="mb-2 px-2 py-1 rounded-lg bg-[#FF5D68]/15 border border-[#FF5D68]/35 text-[10px] font-game font-bold text-[#FF9CA3] flex items-center justify-between">
            <span>Unsold in Set</span>
            <span className="font-numbers font-black">{set.unsoldPlayers}</span>
          </div>
        )}

        {/* Progress Bar */}
        <div className="w-full h-1.5 rounded-full bg-[#071B35] overflow-hidden border border-white/10 mb-3">
          <div
            className={`h-full transition-all duration-300 ${
              set.status === 'Completed'
                ? 'bg-[#B8F34A]'
                : set.status === 'In Progress'
                ? 'bg-[#FF8138]'
                : 'bg-[#35C5E8]/40'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Bottom Row: Avatar Preview Strip + Inspect Action */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
        <div className="flex items-center -space-x-2">
          {set.previewPlayers.slice(0, 4).map((p) => (
            <div
              key={p.id}
              title={p.name}
              className="w-8 h-9 rounded-lg bg-[#071B35] border border-white/25 overflow-hidden flex items-center justify-center shrink-0 shadow"
            >
              <CartoonPlayerArt
                name={p.name}
                role={p.role}
                playerCode={p.playerCode}
                playerTier={p.playerTier}
                cappedStatus={p.cappedStatus}
                avatarConfig={p.avatarConfig}
                accentColor={p.accentColor}
                size="xs"
                isOverseas={p.isOverseas}
                showJerseyNumber={false}
              />
            </div>
          ))}
          {set.totalPlayers > 4 && (
            <span className="ml-3 pl-2 text-[10px] font-numbers font-bold text-white/60">
              +{set.totalPlayers - 4}
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-0.5 text-[10px] font-game font-black uppercase text-[#35C5E8] group-hover:text-[#B8F34A] transition-colors shrink-0">
          <span>Preview</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </button>
  );
}
