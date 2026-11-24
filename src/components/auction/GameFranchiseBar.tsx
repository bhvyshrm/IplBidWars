'use client';

import React from 'react';
import { Franchise } from '@/lib/types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { formatCrores } from '@/lib/utils';

interface GameFranchiseBarProps {
  franchises: Franchise[];
  leadingFranchiseId?: string;
  userFranchiseId?: string;
  onSelectFranchise?: (franchiseId: string) => void;
}

export function GameFranchiseBar({
  franchises,
  leadingFranchiseId,
  userFranchiseId,
  onSelectFranchise,
}: GameFranchiseBarProps) {
  return (
    <div className="w-full bg-[#071B35]/90 border-y border-white/10 backdrop-blur-md px-2 sm:px-4 py-1.5 overflow-x-auto no-scrollbar">
      <div className="flex items-center gap-2 sm:gap-3 min-w-max">
        <div className="flex items-center gap-1.5 pr-2 border-r border-white/15 shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-pulse" />
          <span className="font-game text-[10px] font-black text-[#B8F34A] tracking-wider uppercase">
            FRANCHISE PURSES
          </span>
        </div>

        {franchises.map((f) => {
          const isLeading = f.id === leadingFranchiseId;
          const isUser = f.id === userFranchiseId;

          return (
            <div
              key={f.id}
              onClick={() => onSelectFranchise && onSelectFranchise(f.id)}
              className={`flex items-center gap-2 px-2.5 py-1 rounded-xl transition-all select-none border ${
                isLeading
                  ? 'bg-[#B8F34A]/20 border-[#B8F34A] shadow-[0_0_15px_rgba(184,243,74,0.4)] scale-105'
                  : isUser
                  ? 'bg-[#35C5E8]/15 border-[#35C5E8]/60'
                  : 'bg-[#101C32]/80 border-white/10 hover:border-white/30'
              } ${onSelectFranchise ? 'cursor-pointer' : ''}`}
            >
              {/* Franchise Badge Icon */}
              <FranchiseBadge
                shortName={f.shortName}
                primaryColor={f.primaryColor}
                secondaryColor={f.secondaryColor}
                size="xs"
                isActive={isLeading}
              />

              {/* Franchise Info */}
              <div className="flex flex-col text-left">
                <div className="flex items-center gap-1">
                  <span className="font-game font-black text-[11px] text-white tracking-wide">
                    {f.shortName}
                  </span>
                  {isUser && (
                    <span className="text-[8px] font-game font-bold uppercase text-[#35C5E8] bg-[#35C5E8]/20 px-1 rounded">
                      YOU
                    </span>
                  )}
                  {isLeading && (
                    <span className="text-[8px] font-game font-black uppercase text-[#071B35] bg-[#B8F34A] px-1 rounded animate-pulse">
                      TOP BID
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-[10px] font-numbers">
                  <span
                    className={`font-black ${
                      isLeading ? 'text-[#B8F34A]' : 'text-[#35C5E8]'
                    }`}
                  >
                    {formatCrores(f.purse)}
                  </span>
                  <span className="text-white/40 text-[9px]">
                    ({f.slotsFilled}/25)
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
