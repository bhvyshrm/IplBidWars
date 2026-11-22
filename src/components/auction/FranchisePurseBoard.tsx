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
    <div className="bg-[#141821] border border-[#242D3D] rounded-3xl p-4 flex flex-col h-full shadow-lg">
      <div className="flex items-center justify-between pb-3 border-b border-[#242D3D] mb-3">
        <div className="flex items-center gap-2">
          <Coins className="w-4 h-4 text-[#C7F36B]" />
          <h3 className="font-bold text-[#F8FAFC] text-sm tracking-wide">
            Franchise Purses
          </h3>
        </div>
        <span className="text-[10px] font-mono text-[#929BAA] uppercase">
          10 Franchises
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
                  ? 'bg-[#1C2330] border-[#C7F36B] shadow-[0_0_15px_rgba(199,243,107,0.2)] ring-1 ring-[#C7F36B]'
                  : isUser
                  ? 'bg-[#1C2330] border-[#FF9F43]/40'
                  : 'bg-[#090B10] border-[#242D3D] hover:border-[#323D52]'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {/* Team Pill */}
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center font-black text-[10px] shrink-0 text-white shadow-inner"
                  style={{ backgroundColor: f.primaryColor }}
                >
                  {f.shortName}
                </div>

                <div className="truncate">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[#F8FAFC] truncate">{f.name}</span>
                    {isUser && (
                      <span className="px-1.5 py-0.2 rounded text-[9px] bg-[#C7F36B]/20 text-[#C7F36B] font-mono font-bold">
                        YOU
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-[#929BAA] mt-0.5">
                    <span className="flex items-center gap-0.5">
                      <Users className="w-2.5 h-2.5 text-[#929BAA]" />
                      <span>{f.slotsFilled}/{f.totalSlots}</span>
                    </span>
                    <span className="flex items-center gap-0.5">
                      <Globe className="w-2.5 h-2.5 text-[#FF9F43]" />
                      <span>{f.overseasFilled}/{f.maxOverseas} OS</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Purse Right */}
              <div className="text-right shrink-0 ml-2">
                <div className="font-mono font-bold text-xs text-[#C7F36B]">
                  {formatCrores(f.purse)}
                </div>
                {isLeading ? (
                  <span className="inline-block text-[9px] font-mono font-extrabold uppercase text-[#C7F36B] animate-pulse">
                    LEADING BID
                  </span>
                ) : (
                  <span className="text-[10px] font-mono text-[#929BAA]">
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
