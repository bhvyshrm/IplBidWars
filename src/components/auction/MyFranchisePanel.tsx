'use client';

import React from 'react';
import { Wallet, Users, ChevronRight } from 'lucide-react';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { formatCrores } from '@/lib/utils';

interface MyFranchisePanelProps {
  franchise: AuctionFranchiseState;
  username: string | null;
  gameMode?: 'multiplayer' | 'single_player';
  aiDifficulty?: string | null;
  onInspectSquad: () => void;
}

export function MyFranchisePanel({
  franchise,
  username,
  gameMode = 'multiplayer',
  aiDifficulty,
  onInspectSquad,
}: MyFranchisePanelProps) {
  const remainingSlots = Math.max(0, franchise.totalSlots - franchise.slotsFilled);
  const displayUsername = username || franchise.managerName || 'You';

  return (
    <section
      aria-label="My Franchise Panel"
      data-testid="my-franchise-panel"
      className="relative overflow-hidden game-card p-3.5 border-2 bg-[#071B35]/95 select-none"
      style={{
        borderColor: franchise.primaryColor,
        boxShadow: `0 10px 30px ${franchise.primaryColor}25`,
      }}
    >
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-1.5"
        style={{
          background: `linear-gradient(90deg, ${franchise.primaryColor}, ${franchise.secondaryColor})`,
        }}
      />

      <div className="flex items-center justify-between gap-2 mt-0.5 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <FranchiseBadge
            shortName={franchise.shortName}
            primaryColor={franchise.primaryColor}
            secondaryColor={franchise.secondaryColor}
            textColor={franchise.textColor}
            size="sm"
            isActive={true}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="text-[9px] font-game font-black uppercase px-1.5 py-0.5 rounded whitespace-nowrap leading-none"
                style={{
                  backgroundColor: franchise.primaryColor,
                  color: franchise.textColor,
                }}
              >
                MY FRANCHISE
              </span>
              {gameMode === 'single_player' && (
                <span className="text-[9px] font-game font-black uppercase px-1.5 py-0.5 rounded bg-[#35C5E8]/20 text-[#35C5E8] border border-[#35C5E8]/40 shrink-0 whitespace-nowrap leading-none">
                  {aiDifficulty ? aiDifficulty.toUpperCase() : 'SOLO'}
                </span>
              )}
            </div>
            <h3 className="font-game font-black text-xs sm:text-sm text-white uppercase truncate leading-tight mt-1">
              {franchise.name}
            </h3>
            <span className="text-[10px] font-game font-bold text-white/60 truncate block leading-tight">
              {displayUsername} • {franchise.shortName}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onInspectSquad}
          className="text-[11px] font-game font-bold text-[#35C5E8] hover:underline flex items-center gap-0.5 shrink-0 cursor-pointer"
        >
          <span>Squad</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div
          className="bg-[#101C32] rounded-xl p-2 border"
          style={{ borderColor: `${franchise.secondaryColor}60` }}
        >
          <span className="text-[9px] font-game uppercase text-white/55 flex items-center gap-1">
            <Wallet className="w-3 h-3 text-[#B8F34A]" />
            REMAINING PURSE
          </span>
          <span className="font-numbers font-black text-base text-[#B8F34A] block leading-tight mt-0.5">
            {formatCrores(franchise.purse)}
          </span>
          <span className="text-[9px] font-numbers text-white/55">
            Start {formatCrores(franchise.initialPurse)} • Spent {formatCrores(franchise.spent)}
          </span>
        </div>

        <div
          className="bg-[#101C32] rounded-xl p-2 border"
          style={{ borderColor: `${franchise.secondaryColor}60` }}
        >
          <span className="text-[9px] font-game uppercase text-white/55 flex items-center gap-1">
            <Users className="w-3 h-3 text-[#35C5E8]" />
            SQUAD SLOTS
          </span>
          <span className="font-numbers font-black text-base text-white block leading-tight mt-0.5">
            {franchise.slotsFilled}{' '}
            <span className="text-xs text-white/50">/ {franchise.totalSlots}</span>
          </span>
          <span className="text-[9px] font-game text-[#35C5E8]">
            {remainingSlots} slots available
          </span>
        </div>
      </div>
    </section>
  );
}
