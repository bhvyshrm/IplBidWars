'use client';

import React from 'react';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { formatCrores } from '@/lib/utils';

interface GameFranchiseBarProps {
  franchises: AuctionFranchiseState[];
  leadingFranchiseId?: string | null;
  userFranchiseId?: string | null;
  passedFranchiseIds?: string[];
  aiPendingFranchiseId?: string | null;
  onInspectFranchise?: (franchiseId: string) => void;
}

export function GameFranchiseBar({
  franchises,
  leadingFranchiseId,
  userFranchiseId,
  passedFranchiseIds = [],
  aiPendingFranchiseId,
  onInspectFranchise,
}: GameFranchiseBarProps) {
  return (
    <div className="w-full bg-[#06152A]/95 border-y border-white/10 backdrop-blur-md px-2 sm:px-4 py-1.5 overflow-x-auto no-scrollbar">
      <div className="max-w-7xl mx-auto flex items-center gap-2 sm:gap-2.5 min-w-max">
        <div className="hidden md:flex items-center gap-1.5 pr-2.5 border-r border-white/15 shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-pulse" />
          <span className="font-game text-[10px] font-black text-[#B8F34A] tracking-wider uppercase">
            SCOREBOARD ({franchises.length})
          </span>
        </div>

        {franchises.map((f) => {
          const isLeading = f.id === leadingFranchiseId;
          const isUser = f.id === userFranchiseId;
          const hasPassed = passedFranchiseIds.includes(f.id);
          const isAiThinking = aiPendingFranchiseId === f.id && !isLeading && !hasPassed;
          const remainingSlots = Math.max(0, f.totalSlots - f.slotsFilled);
          const originalPurse =
            f.initialPurse ?? Number((f.purse + f.spent).toFixed(2));

          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onInspectFranchise?.(f.id)}
              title={`${f.name} (${f.shortName})${f.managerName ? ` • ${f.managerName}` : ''} — Start: ${formatCrores(originalPurse)} | Spent: ${formatCrores(f.spent)} | Remaining: ${formatCrores(f.purse)} | Bought: ${f.slotsFilled} (${remainingSlots} left)`}
              className={`relative overflow-hidden flex items-center gap-2 px-2.5 py-1.5 rounded-xl transition-all select-none border-2 text-left cursor-pointer shrink-0 ${
                isLeading
                  ? 'bg-[#102542]'
                  : isUser
                  ? 'bg-[#0E223D]'
                  : hasPassed
                  ? 'bg-[#091324]/80 opacity-65 hover:opacity-90'
                  : 'bg-[#101C32]/90 hover:border-white/40'
              }`}
              style={{
                borderColor: isLeading
                  ? f.primaryColor
                  : isUser
                  ? f.secondaryColor
                  : `${f.primaryColor}70`,
                boxShadow: isLeading
                  ? `0 0 18px ${f.primaryColor}66`
                  : undefined,
              }}
            >
              <span
                aria-hidden="true"
                className="absolute top-0 inset-x-0 h-1"
                style={{
                  background: `linear-gradient(90deg, ${f.primaryColor}, ${f.secondaryColor})`,
                }}
              />

              <FranchiseBadge
                shortName={f.shortName}
                primaryColor={f.primaryColor}
                secondaryColor={f.secondaryColor}
                textColor={f.textColor}
                size="xs"
                isActive={isLeading}
              />

              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1">
                  <span className="font-game font-black text-[11px] text-white tracking-wide">
                    {f.shortName}
                  </span>
                  {f.managerName && (
                    <span className="text-[10px] font-game text-white/75 truncate max-w-[85px]">
                      • {f.managerName}
                    </span>
                  )}
                  {isUser && !f.isAi && (
                    <span className="text-[8px] font-game font-black uppercase text-[#071B35] bg-[#35C5E8] px-1 rounded">
                      YOU
                    </span>
                  )}
                  {f.isAi && (
                    <span className="text-[8px] font-game font-black uppercase text-[#071B35] bg-[#FF8138] px-1 rounded">
                      AI
                    </span>
                  )}
                  {isLeading && (
                    <span
                      className="text-[8px] font-game font-black uppercase px-1 rounded"
                      style={{
                        backgroundColor: f.primaryColor,
                        color: f.textColor,
                      }}
                    >
                      LEADING
                    </span>
                  )}
                  {hasPassed && (
                    <span className="text-[8px] font-game font-black uppercase px-1 rounded bg-white/15 text-white/70">
                      PASSED
                    </span>
                  )}
                  {isAiThinking && (
                    <span className="text-[8px] font-game font-black uppercase px-1 rounded bg-[#FFC94A]/20 text-[#FFC94A] animate-pulse">
                      THINKING
                    </span>
                  )}
                  {f.managerName && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        f.isOnline ? 'bg-[#B8F34A]' : 'bg-white/30'
                      }`}
                      title={
                        f.isAi
                          ? `${f.managerName} (${f.aiDifficulty?.toUpperCase() ?? 'AI'} • ${f.participantStatus ?? 'active'})`
                          : f.isOnline
                          ? `${f.managerName} (Online)`
                          : `${f.managerName} (Offline)`
                      }
                    />
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-[10px] font-numbers leading-tight mt-0.5">
                  <span className="font-black text-[#B8F34A]">
                    {formatCrores(f.purse)}
                  </span>
                  <span className="hidden sm:inline text-white/45 text-[9px]">
                    /{formatCrores(originalPurse)}
                  </span>
                  <span className="hidden sm:inline text-white/55 text-[9px]">
                    • Spent {formatCrores(f.spent)}
                  </span>
                  <span className="text-white/75 text-[9px] font-bold">
                    • {f.slotsFilled}/{f.totalSlots}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
