'use client';

import React from 'react';
import { Franchise } from '@/lib/types';
import { formatCrores, cn } from '@/lib/utils';
import { Coins, Users, Globe } from 'lucide-react';

interface FranchisePurseBoardProps {
  franchises: Franchise[];
  leadingFranchiseId?: string;
  userFranchiseId?: string;
  compact?: boolean;
}

export function FranchisePurseBoard({
  franchises,
  leadingFranchiseId,
  userFranchiseId,
}: FranchisePurseBoardProps) {
  return (
    <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-4 flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-[#1E2838] mb-3">
        <div className="flex items-center gap-2">
          <Coins className="w-4 h-4 text-[#CCFF00]" />
          <h3 className="font-bold text-white text-sm tracking-wide">
            Franchise Purse Tracker
          </h3>
        </div>
        <span className="text-[10px] font-mono text-slate-400 uppercase">
          10 Teams Active
        </span>
      </div>

      {/* Franchises list */}
      <div className="space-y-2 overflow-y-auto max-h-[380px] pr-1">
        {franchises.map((f) => {
          const isLeading = f.id === leadingFranchiseId;
          const isUser = f.id === userFranchiseId;

          return (
            <div
              key={f.id}
              className={cn(
                'p-2.5 rounded-xl border transition-all text-xs flex items-center justify-between',
                isLeading
                  ? 'bg-[#182313] border-[#CCFF00]/50 shadow-[0_0_15px_rgba(204,255,0,0.15)] ring-1 ring-[#CCFF00]/40'
                  : isUser
                  ? 'bg-[#161D2B] border-sky-500/40'
                  : 'bg-[#0E131C] border-[#1E2838] hover:border-[#2A384E]'
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                {/* Team Pill */}
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center font-black text-[10px] shrink-0 text-white"
                  style={{ backgroundColor: f.primaryColor }}
                >
                  {f.shortName}
                </div>

                <div className="truncate">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-100 truncate">{f.name}</span>
                    {isUser && (
                      <span className="px-1 py-0.2 rounded text-[9px] bg-sky-500/20 text-sky-300 font-mono font-bold">
                        YOU
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                    <span className="flex items-center gap-0.5">
                      <Users className="w-2.5 h-2.5 text-slate-500" />
                      <span>{f.slotsFilled}/{f.totalSlots}</span>
                    </span>
                    <span className="flex items-center gap-0.5">
                      <Globe className="w-2.5 h-2.5 text-sky-400" />
                      <span>{f.overseasFilled}/{f.maxOverseas} OS</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Purse Right */}
              <div className="text-right shrink-0 ml-2">
                <div className="font-mono font-bold text-xs text-[#CCFF00]">
                  {formatCrores(f.purse)}
                </div>
                {isLeading ? (
                  <span className="inline-block text-[9px] font-mono font-extrabold uppercase text-[#CCFF00] animate-pulse">
                    ACTIVE BID
                  </span>
                ) : (
                  <span className="text-[10px] font-mono text-slate-500">
                    Spent: {formatCrores(f.spent)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
