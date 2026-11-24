'use client';

import React, { useState } from 'react';
import { BidEvent, Franchise, Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { Activity, Trophy, Gavel } from 'lucide-react';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';

interface GameActivitySidebarProps {
  events: BidEvent[];
  soldRoster: { player: Player; price: number; franchise: Franchise }[];
  franchises: Franchise[];
}

export function GameActivitySidebar({
  events,
  soldRoster,
  franchises,
}: GameActivitySidebarProps) {
  const [activeTab, setActiveTab] = useState<'bids' | 'sold'>('bids');

  return (
    <div className="w-full h-full game-card p-3 sm:p-4 border-2 border-white/15 flex flex-col justify-between select-none">
      {/* Top Header & Tabs */}
      <div>
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/15">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#B8F34A]" />
            <span className="font-game font-black text-xs text-white uppercase tracking-wider">
              AUCTION ACTIVITY
            </span>
          </div>
          <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-ping" />
        </div>

        {/* Tab Toggle */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#071B35] rounded-xl border border-white/10 mb-3">
          <button
            type="button"
            onClick={() => setActiveTab('bids')}
            className={`py-1 px-2 rounded-lg font-game font-black text-[11px] uppercase transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'bids'
                ? 'bg-gradient-to-r from-[#35C5E8] to-[#15A2C5] text-[#071B35] shadow'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Gavel className="w-3 h-3" />
            LIVE BIDS
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sold')}
            className={`py-1 px-2 rounded-lg font-game font-black text-[11px] uppercase transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'sold'
                ? 'bg-gradient-to-r from-[#FFC94A] to-[#FF8138] text-[#071B35] shadow'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Trophy className="w-3 h-3" />
            SOLD ({soldRoster.length})
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto max-h-[380px] sm:max-h-[460px] pr-1 space-y-2">
        {activeTab === 'bids' ? (
          events.length === 0 ? (
            <div className="text-center py-8 text-white/40 text-xs font-game">
              No bids placed yet. Place the opening bid!
            </div>
          ) : (
            events.slice(0, 15).map((evt) => {
              const franchise = franchises.find((f) => f.id === evt.franchiseId);
              const isSold = evt.type === 'SOLD';
              const isUnsold = evt.type === 'UNSOLD';

              return (
                <div
                  key={evt.id}
                  className={`p-2 rounded-xl border transition-all text-left ${
                    isSold
                      ? 'bg-[#B8F34A]/15 border-[#B8F34A]/50 shadow-sm'
                      : isUnsold
                      ? 'bg-[#FF5D68]/15 border-[#FF5D68]/50'
                      : 'bg-[#071B35]/80 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <div className="flex items-center gap-1.5 truncate">
                      {franchise && (
                        <FranchiseBadge
                          shortName={franchise.shortName}
                          primaryColor={franchise.primaryColor}
                          secondaryColor={franchise.secondaryColor}
                          size="xs"
                        />
                      )}
                      <span className="font-game font-black text-xs text-white truncate">
                        {franchise ? franchise.shortName : evt.bidderUsername}
                      </span>
                    </div>

                    <span className="font-numbers text-[9px] text-white/50 shrink-0">
                      {evt.timestamp}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1 text-[11px] font-game">
                    <span className="text-white/70 truncate">{evt.message}</span>
                    {evt.amount > 0 && (
                      <span className="font-numbers font-black text-[#B8F34A] shrink-0">
                        {formatCrores(evt.amount)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )
        ) : (
          /* Sold Players Roster */
          soldRoster.length === 0 ? (
            <div className="text-center py-8 text-white/40 text-xs font-game">
              No players sold yet in this session.
            </div>
          ) : (
            soldRoster.map((item, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-[#071B35] border border-white/15 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 truncate">
                  <FranchiseBadge
                    shortName={item.franchise.shortName}
                    primaryColor={item.franchise.primaryColor}
                    secondaryColor={item.franchise.secondaryColor}
                    size="xs"
                  />
                  <div className="truncate text-left">
                    <span className="font-game font-black text-xs text-white truncate block">
                      {item.player.name}
                    </span>
                    <span className="text-[10px] text-white/60 font-game">
                      {item.player.role} • {item.franchise.shortName}
                    </span>
                  </div>
                </div>

                <span className="font-numbers font-black text-xs text-[#FFC94A] shrink-0">
                  {formatCrores(item.price)}
                </span>
              </div>
            ))
          )
        )}
      </div>

      {/* Footer Meta */}
      <div className="pt-2 mt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-white/50 font-game">
        <span>MEGA AUCTION 2026</span>
        <span className="text-[#35C5E8]">LIVE SYNC</span>
      </div>
    </div>
  );
}
