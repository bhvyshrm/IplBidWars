'use client';

import React from 'react';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { formatCrores } from '@/lib/utils';

interface GameFranchiseBarProps {
  franchises: AuctionFranchiseState[];
  leadingFranchiseId?: string | null;
  userFranchiseId?: string | null;
  onInspectFranchise?: (franchiseId: string) => void;
}

export function GameFranchiseBar({
  franchises,
  leadingFranchiseId,
  userFranchiseId,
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
          const remainingSlots = Math.max(0, f.totalSlots - f.slotsFilled);
          const originalPurse = Number((f.purse + f.spent).toFixed(2));

          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onInspectFranchise?.(f.id)}
              title={`${f.name} — Original: ${formatCrores(originalPurse)} | Remaining: ${formatCrores(f.purse)} | Bought: ${f.slotsFilled} | Slots Left: ${remainingSlots}`}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl transition-all select-none border text-left cursor-pointer ${
                isLeading
                  ? 'bg-[#B8F34A]/18 border-[#B8F34A] shadow-[0_0_16px_rgba(184,243,74,0.35)]'
                  : isUser
                  ? 'bg-[#35C5E8]/15 border-[#35C5E8]/70 hover:border-[#35C5E8]'
                  : 'bg-[#101C32]/85 border-white/12 hover:border-white/35'
              }`}
            >
              <FranchiseBadge
                shortName={f.shortName}
                primaryColor={f.primaryColor}
                secondaryColor={f.secondaryColor}
                size="xs"
                isActive={isLeading}
              />

              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1">
                  <span className="font-game font-black text-[11px] text-white tracking-wide truncate max-w-[100px]">
                    {f.name}
                  </span>
                  {isUser && (
                    <span className="text-[8px] font-game font-black uppercase text-[#071B35] bg-[#35C5E8] px-1 rounded">
                      YOU
                    </span>
                  )}
                  {isLeading && (
                    <span className="text-[8px] font-game font-black uppercase text-[#071B35] bg-[#B8F34A] px-1 rounded">
                      LEADING
                    </span>
                  )}
                  {f.managerName && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        f.isOnline ? 'bg-[#B8F34A]' : 'bg-white/30'
                      }`}
                      title={
                        f.isOnline
                          ? `${f.managerName} (Online)`
                          : `${f.managerName} (Offline)`
                      }
                    />
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-[10px] font-numbers leading-tight mt-0.5">
                  <span
                    className={`font-black ${
                      isLeading ? 'text-[#B8F34A]' : 'text-[#35C5E8]'
                    }`}
                  >
                    {formatCrores(f.purse)}
                  </span>
                  <span className="text-white/40 text-[9px]">
                    / {formatCrores(originalPurse)}
                  </span>
                  <span className="text-white/55 text-[9px]">
                    • {f.slotsFilled} bought ({remainingSlots} left)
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
