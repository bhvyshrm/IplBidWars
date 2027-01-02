'use client';

import React from 'react';
import { Bot, Loader2, Lock, Plus, Trash2, Users } from 'lucide-react';
import { FRANCHISE_CATALOG } from '@/lib/franchises';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { AiDifficulty } from '@/db/schema';
import type { ConfigureAiFillInput } from '@/lib/validation/rooms';

interface MultiplayerAiFillPanelProps {
  room: PublicRoomSnapshot;
  isHost: boolean;
  isUpdating: boolean;
  onConfigure: (payload: ConfigureAiFillInput) => Promise<void>;
}

const DIFFICULTIES: { id: AiDifficulty; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

export function MultiplayerAiFillPanel({
  room,
  isHost,
  isUpdating,
  onConfigure,
}: MultiplayerAiFillPanelProps) {
  const humanCount = room.participants.filter((p) => !p.isAi).length;
  const aiCount = room.participants.filter((p) => p.isAi).length;
  const totalCount = room.participants.length;
  const maxTeams = Math.min(room.maxParticipants, FRANCHISE_CATALOG.length);
  const openSlots = Math.max(0, maxTeams - totalCount);
  const activeDifficulty: AiDifficulty = room.aiDifficulty ?? 'medium';

  const ownerByFranchise = new Map(
    room.participants
      .filter((p) => p.selectedFranchise)
      .map((p) => [p.selectedFranchise as string, p])
  );

  return (
    <section
      aria-label="Computer AI Teams"
      data-testid="multiplayer-ai-fill-panel"
      className="rounded-2xl bg-[#0B192E]/88 backdrop-blur-md border border-[#38BDF8]/30 p-4 sm:p-5 space-y-3.5"
    >
      {/* Header + Live Breakdown */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/35 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-[#38BDF8]" />
          </div>
          <div className="min-w-0">
            <h3 className="font-game font-black text-xs sm:text-sm uppercase tracking-wider text-white flex items-center gap-2">
              <span>Computer (AI) Teams</span>
              {isUpdating && (
                <Loader2 className="w-3.5 h-3.5 text-[#38BDF8] animate-spin shrink-0" />
              )}
            </h3>
            <p
              data-testid="ai-fill-summary"
              className="text-[11px] font-game text-slate-300 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
            >
              <span className="text-[#C7F36B] font-bold">
                {humanCount} {humanCount === 1 ? 'Human' : 'Humans'}
              </span>
              <span className="text-white/30">•</span>
              <span className="text-[#38BDF8] font-bold">
                {aiCount} Computer (AI)
              </span>
              <span className="text-white/30">•</span>
              <span className="font-numbers font-bold text-white">
                {totalCount}/{maxTeams} Teams Filled
              </span>
            </p>
          </div>
        </div>

        {/* Difficulty Selector (interactive for host, badge for guests) */}
        {isHost && room.status === 'waiting' ? (
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#071426] border border-white/10 self-start sm:self-auto"
            role="group"
            aria-label="AI Difficulty"
          >
            {DIFFICULTIES.map((d) => {
              const active = activeDifficulty === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  disabled={isUpdating}
                  data-testid={`ai-difficulty-${d.id}`}
                  aria-pressed={active}
                  onClick={() =>
                    void onConfigure({
                      mode: 'set_count',
                      aiCount,
                      difficulty: d.id,
                    })
                  }
                  className={`h-8 px-2.5 sm:px-3 rounded-lg text-[11px] font-game font-bold transition-all cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-[#38BDF8]/20 text-[#F8FAFC] border border-[#38BDF8]/60 shadow-[0_0_12px_rgba(56,189,248,0.2)]'
                      : 'text-slate-300 border border-transparent hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#071426] border border-white/10 text-[11px] font-game font-bold text-[#38BDF8] self-start sm:self-auto">
            <Bot className="w-3.5 h-3.5" />
            <span>
              {aiCount > 0
                ? `AI Difficulty: ${activeDifficulty.toUpperCase()}`
                : 'Humans Only'}
            </span>
          </span>
        )}
      </div>

      {/* Host Controls */}
      {isHost && room.status === 'waiting' ? (
        <>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={isUpdating || openSlots === 0}
              data-testid="ai-fill-remaining-btn"
              onClick={() =>
                void onConfigure({
                  mode: 'fill_remaining',
                  difficulty: activeDifficulty,
                })
              }
              className="stadium-btn-tier1 !min-h-[48px] flex-1 text-xs sm:text-sm gap-2 px-4"
            >
              <Bot className="w-4 h-4 text-[#070E1A] shrink-0" />
              <span>
                {openSlots === 0
                  ? `All ${maxTeams} Teams Filled`
                  : `Fill Remaining with Computer (${maxTeams} Teams)`}
              </span>
            </button>

            <button
              type="button"
              disabled={isUpdating || aiCount === 0}
              data-testid="ai-clear-btn"
              onClick={() =>
                void onConfigure({
                  mode: 'set_count',
                  aiCount: 0,
                  difficulty: activeDifficulty,
                })
              }
              className="stadium-btn-tier3 !h-12 sm:!h-auto sm:min-h-[48px] px-4 gap-1.5 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 text-slate-300" />
              <span>Clear AI Teams</span>
            </button>
          </div>

          {/* Individual Franchise Toggle Chips */}
          <div className="space-y-1.5">
            <span className="block text-[10px] font-game font-bold uppercase tracking-[0.14em] text-slate-400">
              Toggle Individual Computer Teams
            </span>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {FRANCHISE_CATALOG.map((f) => {
                const owner = ownerByFranchise.get(f.id);
                const isHumanHeld = Boolean(owner && !owner.isAi);
                const isAiHeld = Boolean(owner && owner.isAi);
                const disabled = isUpdating || isHumanHeld || (!isAiHeld && openSlots === 0);

                return (
                  <button
                    key={f.id}
                    type="button"
                    disabled={disabled}
                    data-testid={`ai-toggle-${f.id}`}
                    title={
                      isHumanHeld
                        ? `${f.shortName} is managed by ${owner?.displayName}`
                        : isAiHeld
                        ? `Remove Computer (AI) from ${f.shortName}`
                        : `Assign Computer (AI) to ${f.shortName}`
                    }
                    onClick={() =>
                      void onConfigure({
                        mode: 'toggle_franchise',
                        franchiseId: f.id,
                        enabled: !isAiHeld,
                        difficulty: activeDifficulty,
                      })
                    }
                    className={`h-11 rounded-xl border text-[10px] font-game font-bold flex flex-col items-center justify-center leading-tight transition-all cursor-pointer disabled:cursor-not-allowed ${
                      isHumanHeld
                        ? 'bg-[#C7F36B]/10 border-[#C7F36B]/30 text-[#C7F36B] opacity-85'
                        : isAiHeld
                        ? 'bg-[#0F1E36] border-[#38BDF8]/65 text-white hover:border-[#FF5D68]/70 hover:bg-[#FF5D68]/10'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09] hover:border-[#38BDF8]/40 hover:text-white disabled:opacity-40'
                    }`}
                  >
                    <span>{f.shortName}</span>
                    <span className="text-[8px] font-semibold mt-0.5 inline-flex items-center gap-0.5">
                      {isHumanHeld ? (
                        <>
                          <Lock className="w-2 h-2" />
                          <span>P</span>
                        </>
                      ) : isAiHeld ? (
                        <span className="text-[#38BDF8]">AI</span>
                      ) : (
                        <>
                          <Plus className="w-2 h-2" />
                          <span>AI</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <div className="flex items-center gap-2 text-xs font-game text-slate-300 bg-[#071426]/70 border border-white/8 rounded-xl px-3 py-2">
          <Users className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
          <span>
            The host manages Computer (AI) teams for unoccupied franchises.
          </span>
        </div>
      )}

      <p className="text-[11px] font-game text-slate-400 leading-relaxed">
        Invite friends anytime—if a friend joins or picks an AI team&apos;s
        franchise, they&apos;ll automatically take that spot.
      </p>
    </section>
  );
}
