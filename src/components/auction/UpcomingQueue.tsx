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
    <div className="bg-[#141821] border border-[#242D3D] rounded-3xl p-4 flex flex-col h-full shadow-lg">
      <div className="flex items-center justify-between pb-3 border-b border-[#242D3D] mb-3">
        <div className="flex items-center gap-2">
          <ListOrdered className="w-4 h-4 text-[#C7F36B]" />
          <h3 className="font-bold text-[#F8FAFC] text-sm tracking-wide">
            Upcoming Players
          </h3>
        </div>
        <span className="text-[10px] font-mono text-[#929BAA] uppercase">
          {queue.length} in Queue
        </span>
      </div>

      {/* Queue List */}
      <div className="space-y-2 overflow-y-auto max-h-[380px] pr-1">
        {queue.map((p, idx) => (
          <div
            key={p.id}
            onClick={() => onSelectUpcoming && onSelectUpcoming(p)}
            className="p-2.5 rounded-xl bg-[#090B10] border border-[#242D3D] hover:border-[#C7F36B]/60 hover:bg-[#1C2330] transition-all cursor-pointer flex items-center justify-between text-xs group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-5 font-mono text-[11px] text-[#929BAA] text-center shrink-0">
                #{idx + 2}
              </span>
              <div className="truncate">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[#F8FAFC] group-hover:text-[#C7F36B] transition-colors truncate">
                    {p.name}
                  </span>
                  {p.isOverseas && <OverseasBadge size="xs" />}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-[#929BAA] mt-0.5">
                  <RoleBadge role={p.role} size="xs" />
                  <span>•</span>
                  <span>{p.nationality}</span>
                </div>
              </div>
            </div>

            <div className="text-right shrink-0 ml-2">
              <span className="text-[10px] uppercase font-mono text-[#929BAA] block">Base</span>
              <span className="font-mono font-bold text-[#F8FAFC] text-xs">
                {formatCrores(p.basePrice)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
