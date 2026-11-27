'use client';

import React, { useState } from 'react';
import { Activity, Trophy, Gavel } from 'lucide-react';
import type { Player } from '@/lib/types';
import type {
  AuctionActivityItem,
  AuctionFranchiseState,
} from '@/lib/realtime/auction-types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { formatCrores } from '@/lib/utils';

interface GameActivitySidebarProps {
  activity: AuctionActivityItem[];
  franchises: AuctionFranchiseState[];
  playersCatalog: Player[];
  isDemo: boolean;
}

export function GameActivitySidebar({
  activity,
  franchises,
  playersCatalog,
  isDemo,
}: GameActivitySidebarProps) {
  const [activeTab, setActiveTab] = useState<'timeline' | 'sold'>('timeline');

  const soldEntries = franchises.flatMap((f) =>
    f.purchasedPlayers.map((entry) => {
      const player = playersCatalog.find((p) => p.id === entry.playerId);
      return player ? { player, price: entry.price, franchise: f } : null;
    })
  ).filter(Boolean) as {
    player: Player;
    price: number;
    franchise: AuctionFranchiseState;
  }[];

  return (
    <aside
      aria-label="Live Auction Activity"
      className="w-full game-card p-3 sm:p-4 border-2 border-white/15 flex flex-col select-none"
    >
      {/* Header & Tabs */}
      <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-white/12">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#B8F34A]" />
          <span className="font-game font-black text-xs text-white uppercase tracking-wider">
            LIVE ACTIVITY
          </span>
        </div>
        <span className="text-[10px] font-game font-bold uppercase text-[#35C5E8]">
          {isDemo ? 'DEMO' : 'LIVE'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#071B35] rounded-xl border border-white/10 mb-3">
        <button
          type="button"
          onClick={() => setActiveTab('timeline')}
          className={`py-1.5 px-2 rounded-lg font-game font-black text-[11px] uppercase transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'timeline'
              ? 'bg-gradient-to-r from-[#35C5E8] to-[#15A2C5] text-[#071B35] shadow'
              : 'text-white/60 hover:text-white'
          }`}
        >
          <Gavel className="w-3 h-3" />
          TIMELINE
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sold')}
          className={`py-1.5 px-2 rounded-lg font-game font-black text-[11px] uppercase transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'sold'
              ? 'bg-gradient-to-r from-[#FFC94A] to-[#FF8138] text-[#071B35] shadow'
              : 'text-white/60 hover:text-white'
          }`}
        >
          <Trophy className="w-3 h-3" />
          SOLD ({soldEntries.length})
        </button>
      </div>

      {/* Scrollable Feed */}
      <div className="flex-1 overflow-y-auto max-h-[340px] lg:max-h-[420px] pr-1 space-y-2">
        {activeTab === 'timeline' ? (
          activity.length === 0 ? (
            <div className="text-center py-8 text-white/45 text-xs font-game">
              Waiting for the first bid...
            </div>
          ) : (
            activity.slice(0, 25).map((evt) => {
              const franchise = evt.franchiseId
                ? franchises.find((f) => f.id === evt.franchiseId)
                : undefined;
              const isSold = evt.type === 'SOLD';
              const isUnsold = evt.type === 'UNSOLD';
              const isPresence =
                evt.type === 'PARTICIPANT_JOINED' ||
                evt.type === 'PARTICIPANT_LEFT' ||
                evt.type === 'PARTICIPANT_RECONNECTED' ||
                evt.type === 'PARTICIPANT_DISCONNECTED';

              return (
                <div
                  key={evt.id}
                  className={`p-2.5 rounded-xl border text-left transition-colors ${
                    isSold
                      ? 'bg-[#B8F34A]/15 border-[#B8F34A]/50'
                      : isUnsold
                      ? 'bg-[#FF5D68]/15 border-[#FF5D68]/50'
                      : isPresence
                      ? 'bg-[#35C5E8]/10 border-[#35C5E8]/35'
                      : 'bg-[#071B35]/85 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {franchise && (
                        <FranchiseBadge
                          shortName={franchise.shortName}
                          primaryColor={franchise.primaryColor}
                          secondaryColor={franchise.secondaryColor}
                          size="xs"
                        />
                      )}
                      <span className="font-game font-black text-xs text-white truncate">
                        {franchise
                          ? franchise.shortName
                          : evt.actorName || 'AUCTIONEER'}
                      </span>
                    </div>
                    <span className="font-numbers text-[10px] text-white/45 shrink-0">
                      {evt.timestamp}
                    </span>
                  </div>

                  <p className="text-[11px] font-game text-white/80 leading-snug">
                    {evt.message}
                  </p>

                  {evt.type === 'BID' && evt.amount && (
                    <div className="mt-1 flex items-center justify-between text-[10px] font-numbers">
                      <span className="text-white/50">
                        {evt.previousAmount
                          ? `Prev: ${formatCrores(evt.previousAmount)}`
                          : 'Opening Bid'}
                      </span>
                      <span className="font-black text-[#B8F34A]">
                        Latest: {formatCrores(evt.amount)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )
        ) : soldEntries.length === 0 ? (
          <div className="text-center py-8 text-white/45 text-xs font-game">
            No players sold yet in this session.
          </div>
        ) : (
          soldEntries.map((item) => (
            <div
              key={`${item.franchise.id}-${item.player.id}`}
              className="p-2.5 rounded-xl bg-[#071B35] border border-white/15 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FranchiseBadge
                  shortName={item.franchise.shortName}
                  primaryColor={item.franchise.primaryColor}
                  secondaryColor={item.franchise.secondaryColor}
                  size="xs"
                />
                <div className="min-w-0 text-left">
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
        )}
      </div>
    </aside>
  );
}
