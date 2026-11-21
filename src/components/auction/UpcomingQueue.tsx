'use client';

import React from 'react';
import { Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { RoleBadge, OverseasBadge } from '@/components/ui/Badge';
import { ListOrdered } from 'lucide-react';

interface UpcomingQueueProps {
  players: Player[];
  activePlayerId: string;
  onSelectUpcoming?: (player: Player) => void;
  compact?: boolean;
}

export function UpcomingQueue({
  players,
  activePlayerId,
  onSelectUpcoming,
}: UpcomingQueueProps) {
  const queue = players.filter((p) => p.id !== activePlayerId);

  return (
    <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-4 flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-[#1E2838] mb-3">
        <div className="flex items-center gap-2">
          <ListOrdered className="w-4 h-4 text-[#CCFF00]" />
          <h3 className="font-bold text-white text-sm tracking-wide">
            Upcoming Auction Queue
          </h3>
        </div>
        <span className="text-[10px] font-mono text-slate-400 uppercase">
          {queue.length} In Deck
        </span>
      </div>

      {/* Queue List */}
      <div className="space-y-2 overflow-y-auto max-h-[380px] pr-1">
        {queue.map((p, idx) => (
          <div
            key={p.id}
            onClick={() => onSelectUpcoming && onSelectUpcoming(p)}
            className="p-2.5 rounded-xl bg-[#0E131C] border border-[#1E2838] hover:border-[#2A384E] hover:bg-[#161D2B] transition-all cursor-pointer flex items-center justify-between text-xs group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-5 font-mono text-[11px] text-slate-500 text-center shrink-0">
                #{idx + 2}
              </span>
              <div className="truncate">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-200 group-hover:text-[#CCFF00] transition-colors truncate">
                    {p.name}
                  </span>
                  {p.isOverseas && <OverseasBadge size="xs" />}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5">
                  <RoleBadge role={p.role} size="xs" />
                  <span>•</span>
                  <span>{p.nationality}</span>
                </div>
              </div>
            </div>

            <div className="text-right shrink-0 ml-2">
              <span className="text-[10px] uppercase font-mono text-slate-400 block">Base</span>
              <span className="font-mono font-bold text-slate-300 text-xs">
                {formatCrores(p.basePrice)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
