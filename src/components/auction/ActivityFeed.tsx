'use client';

import React from 'react';
import { BidEvent, Franchise } from '@/lib/types';
import { formatCrores, cn } from '@/lib/utils';
import { Activity, Gavel, ArrowUpRight, Flame } from 'lucide-react';

interface ActivityFeedProps {
  events: BidEvent[];
  franchises: Franchise[];
  compact?: boolean;
}

export function ActivityFeed({ events, franchises }: ActivityFeedProps) {
  const getFranchise = (id: string) => franchises.find((f) => f.id === id);

  return (
    <div className="bg-[#141821] border border-[#242D3D] rounded-3xl p-4 flex flex-col h-full shadow-lg">
      <div className="flex items-center justify-between pb-3 border-b border-[#242D3D] mb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#FF9F43]" />
          <h3 className="font-bold text-[#F8FAFC] text-sm tracking-wide">
            Live Bid History
          </h3>
        </div>
        <span className="flex items-center gap-1 text-[10px] font-mono text-[#C7F36B] bg-[#C7F36B]/10 px-2 py-0.5 rounded-full border border-[#C7F36B]/30 font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B] animate-pulse" />
          STREAMING
        </span>
      </div>

      {/* Events Stream */}
      <div className="space-y-2 overflow-y-auto max-h-[380px] pr-1">
        {events.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#929BAA] italic">
            Waiting for opening bid...
          </div>
        ) : (
          events.slice().reverse().map((ev, index) => {
            const franchise = getFranchise(ev.franchiseId);
            const isHammer = ev.type.startsWith('HAMMER') || ev.type === 'SOLD';

            return (
              <div
                key={ev.id || index}
                className={cn(
                  'p-2.5 rounded-xl border transition-all text-xs flex items-start gap-2.5',
                  isHammer
                    ? 'bg-[#FF9F43]/15 border-[#FF9F43]/40'
                    : index === 0
                    ? 'bg-[#1C2330] border-[#C7F36B]/50'
                    : 'bg-[#090B10] border-[#242D3D]'
                )}
              >
                {/* Event Icon */}
                <div className="mt-0.5 shrink-0">
                  {isHammer ? (
                    <Gavel className="w-4 h-4 text-[#FF9F43]" />
                  ) : index === 0 ? (
                    <Flame className="w-4 h-4 text-[#C7F36B] animate-bounce" />
                  ) : (
                    <ArrowUpRight className="w-4 h-4 text-[#929BAA]" />
                  )}
                </div>

                {/* Event Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-[#F8FAFC] truncate">
                      {franchise ? franchise.name : ev.bidderUsername}
                    </span>
                    <span className="text-[10px] font-mono text-[#929BAA] shrink-0">
                      {ev.timestamp}
                    </span>
                  </div>

                  <p className="text-[#929BAA] text-[11px] mt-0.5">{ev.message}</p>
                </div>

                {/* Amount */}
                {ev.amount > 0 && (
                  <div className="font-mono font-bold text-[#C7F36B] text-xs shrink-0 self-center">
                    {formatCrores(ev.amount)}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
