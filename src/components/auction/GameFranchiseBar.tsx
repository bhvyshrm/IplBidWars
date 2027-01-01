'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  const prevPursesRef = useRef<Record<string, number>>({});
  const hasMountedRef = useRef(false);
  const [flashingPurseIds, setFlashingPurseIds] = useState<Record<string, number>>({});

  useEffect(() => {
    const nextMap: Record<string, number> = {};
    const changed: string[] = [];

    for (const f of franchises) {
      nextMap[f.id] = f.purse;
      if (hasMountedRef.current) {
        const prev = prevPursesRef.current[f.id];
        if (typeof prev === 'number' && f.purse !== prev) {
          changed.push(f.id);
        }
      }
    }

    prevPursesRef.current = nextMap;
    hasMountedRef.current = true;

    if (changed.length > 0) {
      const stamp = Date.now();
      setFlashingPurseIds((curr) => {
        const updated = { ...curr };
        for (const id of changed) updated[id] = stamp;
        return updated;
      });
      const timer = setTimeout(() => {
        setFlashingPurseIds((curr) => {
          const updated = { ...curr };
          for (const id of changed) {
            if (updated[id] === stamp) delete updated[id];
          }
          return updated;
        });
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [franchises]);

  return (
    <div className="w-full bg-[#06152A]/95 border-y border-white/10 backdrop-blur-md px-3 sm:px-5 py-2.5 overflow-x-auto no-scrollbar">
      <div className="max-w-7xl mx-auto flex items-center gap-2.5 sm:gap-3 min-w-max">
        <div className="hidden md:flex items-center gap-2 pr-3 border-r border-white/12 shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-pulse" />
          <span className="font-game text-[10px] font-black text-[#B8F34A] tracking-wider uppercase">
            TEAMS ({franchises.length})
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
          const purseFlashStamp = flashingPurseIds[f.id];

          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onInspectFranchise?.(f.id)}
              title={`${f.name} (${f.shortName})${f.managerName ? ` • ${f.managerName}` : ''} — Start: ${formatCrores(originalPurse)} | Spent: ${formatCrores(f.spent)} | Remaining: ${formatCrores(f.purse)} | Bought: ${f.slotsFilled} (${remainingSlots} left)`}
              className={`relative overflow-hidden flex items-center gap-2.5 px-3 sm:px-3.5 py-2 rounded-xl transition-all duration-200 select-none border text-left cursor-pointer shrink-0 ${
                isLeading
                  ? 'bg-[#12294A] border-2 scale-[1.02]'
                  : isUser
                  ? 'bg-[#0F2442] border-2'
                  : hasPassed
                  ? 'bg-[#091324]/75 opacity-60 hover:opacity-90'
                  : 'bg-[#101C32]/85 hover:border-white/35'
              }`}
              style={{
                borderColor: isLeading
                  ? f.primaryColor
                  : isUser
                  ? f.secondaryColor
                  : `${f.primaryColor}45`,
                boxShadow: isLeading
                  ? `0 0 18px ${f.primaryColor}55`
                  : isUser
                  ? `0 0 12px ${f.secondaryColor}28`
                  : undefined,
              }}
            >
              {isLeading && (
                <span
                  key={`lead-ring-${f.id}-${f.purse}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-xl border-2 animate-team-flash"
                  style={{ borderColor: f.primaryColor }}
                />
              )}
              <span
                aria-hidden="true"
                className="absolute top-0 inset-x-0 h-[3px]"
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
                <div className="flex items-center gap-1.5">
                  <span className="font-game font-black text-xs text-white tracking-wide">
                    {f.shortName}
                  </span>
                  {isUser && !f.isAi && (
                    <span className="text-[9px] font-game font-black uppercase text-[#071B35] bg-[#35C5E8] px-1.5 py-0.5 rounded leading-none">
                      YOU
                    </span>
                  )}
                  {f.isAi && (
                    <span className="text-[9px] font-game font-black uppercase text-[#071B35] bg-[#FF8138] px-1.5 py-0.5 rounded leading-none">
                      AI
                    </span>
                  )}
                  {isLeading && (
                    <span
                      className="text-[9px] font-game font-black uppercase px-1.5 py-0.5 rounded leading-none"
                      style={{
                        backgroundColor: f.primaryColor,
                        color: f.textColor,
                      }}
                    >
                      BID
                    </span>
                  )}
                  {hasPassed && (
                    <span className="text-[9px] font-game font-black uppercase px-1.5 py-0.5 rounded leading-none bg-white/15 text-white/70">
                      OUT
                    </span>
                  )}
                  {isAiThinking && (
                    <span className="text-[9px] font-game font-black uppercase px-1.5 py-0.5 rounded leading-none bg-[#FFC94A]/20 text-[#FFC94A] animate-pulse">
                      ...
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

                <div className="flex items-center gap-2 text-[11px] font-numbers leading-tight mt-0.5">
                  <span
                    key={purseFlashStamp ? `pf-${purseFlashStamp}` : `p-${f.purse}`}
                    className={`font-black text-[#B8F34A] inline-block ${
                      purseFlashStamp ? 'animate-purse-flash' : ''
                    }`}
                  >
                    {formatCrores(f.purse)}
                  </span>
                  <span className="text-white/70 text-[10px] font-bold">
                    {f.slotsFilled}/{f.totalSlots}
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
