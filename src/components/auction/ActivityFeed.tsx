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
    <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-4 flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-[#1E2838] mb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#CCFF00]" />
          <h3 className="font-bold text-white text-sm tracking-wide">
            Live Auction Activity Log
          </h3>
        </div>
        <span className="flex items-center gap-1 text-[10px] font-mono text-[#CCFF00] bg-[#CCFF00]/10 px-2 py-0.5 rounded-full border border-[#CCFF00]/30">
          <span className="w-1.5 h-1.5 rounded-full bg-[#CCFF00] animate-pulse" />
          SYNCED
        </span>
      </div>

      {/* Events Stream */}
      <div className="space-y-2 overflow-y-auto max-h-[380px] pr-1">
        {events.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500 italic">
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
                    ? 'bg-amber-950/20 border-amber-500/30'
                    : index === 0
                    ? 'bg-[#182313] border-[#CCFF00]/40'
                    : 'bg-[#0E131C] border-[#1E2838]'
                )}
              >
                {/* Event Icon */}
                <div className="mt-0.5 shrink-0">
                  {isHammer ? (
                    <Gavel className="w-4 h-4 text-amber-400" />
                  ) : index === 0 ? (
                    <Flame className="w-4 h-4 text-[#CCFF00] animate-bounce" />
                  ) : (
                    <ArrowUpRight className="w-4 h-4 text-slate-500" />
                  )}
                </div>

                {/* Event Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-slate-200 truncate">
                      {franchise ? franchise.name : ev.bidderUsername}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {ev.timestamp}
                    </span>
                  </div>

                  <p className="text-slate-400 text-[11px] mt-0.5">{ev.message}</p>
                </div>

                {/* Amount */}
                {ev.amount > 0 && (
                  <div className="font-mono font-bold text-slate-100 text-xs shrink-0 self-center">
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
