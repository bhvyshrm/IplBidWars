'use client';

import React from 'react';
import { Archive, ShieldAlert } from 'lucide-react';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import type { SetOEntryWithAvatar, SetOUnsoldSummary } from '@/lib/set-overview';
import { formatCrores } from '@/lib/utils';

interface SetOUnsoldSectionProps {
  setO: SetOUnsoldSummary;
  onInspectEntry?: (entry: SetOEntryWithAvatar) => void;
}

export function SetOUnsoldSection({
  setO,
  onInspectEntry,
}: SetOUnsoldSectionProps) {
  return (
    <section
      aria-label="Set O — Unsold Players"
      data-testid="set-o-section"
      className="game-card-elevated p-4 sm:p-5 border-2 border-[#FF8138]/50 bg-gradient-to-b from-[#231428]/90 to-[#0B172A]/95"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 mb-3 border-b border-white/12">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FF8138]/20 border border-[#FF8138]/50 flex items-center justify-center shrink-0">
            <Archive className="w-5 h-5 text-[#FF8138]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display text-2xl text-[#FF8138] leading-none">
                SET O — UNSOLD PLAYERS
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-game font-black uppercase bg-[#FF5D68]/20 text-[#FF9CA3] border border-[#FF5D68]/40">
                DYNAMIC POOL
              </span>
            </div>
            <p className="text-[11px] font-game text-white/65 mt-0.5">
              Separate dynamic pool populated by capped main-pool players marked Unsold (uncapped players excluded per auction rules). Not part of the A → P set sequence.
            </p>
          </div>
        </div>

        <div className="bg-[#071B35] border border-[#FF8138]/40 rounded-xl px-3.5 py-2 text-center shrink-0">
          <span className="text-[9px] font-game uppercase text-white/55 block">
            Total Unsold
          </span>
          <span
            data-testid="set-o-total-count"
            className="font-numbers font-black text-xl text-[#FF8138]"
          >
            {setO.totalUnsold}
          </span>
        </div>
      </div>

      {setO.entries.length === 0 ? (
        <div className="rounded-2xl bg-[#071B35]/75 border border-dashed border-white/15 p-5 text-center text-xs font-game text-white/60 flex flex-col items-center gap-1.5">
          <ShieldAlert className="w-5 h-5 text-[#FF8138]/80" />
          <span>
            No players in Set O yet. Capped players who go unsold during the live auction appear here automatically.
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[320px] overflow-y-auto pr-1">
          {setO.entries.map((entry) => (
            <button
              key={entry.playerId}
              type="button"
              onClick={() => onInspectEntry?.(entry)}
              className="text-left p-3 rounded-xl bg-[#071B35]/90 border border-[#FF5D68]/35 hover:border-[#FF8138] transition-colors flex items-center gap-3 cursor-pointer"
            >
              <div className="w-11 h-12 rounded-lg bg-[#101C32] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center">
                <CartoonPlayerArt
                  name={entry.playerName}
                  role={entry.primaryRole}
                  playerCode={entry.playerCode}
                  cappedStatus={entry.cappedStatus}
                  avatarConfig={entry.avatarConfig}
                  accentColor="#FF5D68"
                  size="sm"
                  isOverseas={entry.isOverseas}
                />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-numbers font-black text-[10px] text-[#FFC94A]">
                    {entry.playerCode}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-game font-black uppercase bg-[#FF5D68]/20 text-[#FF9CA3]">
                    UNSOLD
                  </span>
                </div>
                <h4 className="font-game font-black text-xs text-white truncate">
                  {entry.playerName}
                </h4>
                <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-game text-white/65">
                  <span>
                    Orig: <strong className="text-[#35C5E8]">Set {entry.originalSet}</strong> •{' '}
                    {entry.primaryRole}
                  </span>
                  <span className="font-numbers font-black text-[#FFC94A] shrink-0">
                    {formatCrores(entry.basePrice)}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
