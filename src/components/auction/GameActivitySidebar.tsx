'use client';

import React, { useState } from 'react';
import { Activity, Trophy, Gavel, Archive } from 'lucide-react';
import type { Player } from '@/lib/types';
import type {
  AuctionActivityItem,
  AuctionFranchiseState,
  SetOUnsoldEntry,
} from '@/lib/realtime/auction-types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { formatCrores } from '@/lib/utils';

interface GameActivitySidebarProps {
  activity: AuctionActivityItem[];
  franchises: AuctionFranchiseState[];
  playersCatalog: Player[];
  setOUnSoldLog?: SetOUnsoldEntry[];
  isDemo: boolean;
  onInspectPlayer?: (player: Player) => void;
}

export function GameActivitySidebar({
  activity,
  franchises,
  playersCatalog,
  setOUnSoldLog = [],
  isDemo,
  onInspectPlayer,
}: GameActivitySidebarProps) {
  const [activeTab, setActiveTab] = useState<'timeline' | 'sold' | 'set_o'>('timeline');
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const playerMap = new Map(playersCatalog.map((p) => [p.id, p]));

  const soldEntries = franchises
    .flatMap((f) =>
      f.purchasedPlayers.map((entry) => {
        const player = playerMap.get(entry.playerId);
        return player ? { player, price: entry.price, franchise: f } : null;
      })
    )
    .filter(Boolean) as {
    player: Player;
    price: number;
    franchise: AuctionFranchiseState;
  }[];

  const latestBidId = activity.find((a) => a.type === 'BID')?.id;

  return (
    <aside
      aria-label="Live Auction Activity"
      className="w-full game-card p-4 border border-white/12 flex flex-col select-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#B8F34A]" />
          <span className="font-game font-black text-xs text-white uppercase tracking-wider">
            AUCTION FEED
          </span>
        </div>
        <span className="text-[10px] font-game font-bold uppercase text-[#35C5E8]">
          {isDemo ? 'DEMO' : 'LIVE'}
        </span>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#071B35]/85 rounded-xl border border-white/10 mb-3.5">
        <button
          type="button"
          onClick={() => setActiveTab('timeline')}
          className={`py-1.5 px-1.5 rounded-lg font-game font-black text-[10px] uppercase transition-all flex items-center justify-center gap-1 cursor-pointer ${
            activeTab === 'timeline'
              ? 'bg-gradient-to-r from-[#35C5E8] to-[#15A2C5] text-[#071B35] shadow'
              : 'text-white/60 hover:text-white'
          }`}
        >
          <Gavel className="w-3 h-3" />
          FEED
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sold')}
          className={`py-1.5 px-1.5 rounded-lg font-game font-black text-[10px] uppercase transition-all flex items-center justify-center gap-1 cursor-pointer ${
            activeTab === 'sold'
              ? 'bg-gradient-to-r from-[#B8F34A] to-[#84CC16] text-[#071B35] shadow'
              : 'text-white/60 hover:text-white'
          }`}
        >
          <Trophy className="w-3 h-3" />
          SOLD ({soldEntries.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('set_o')}
          className={`py-1.5 px-1.5 rounded-lg font-game font-black text-[10px] uppercase transition-all flex items-center justify-center gap-1 cursor-pointer ${
            activeTab === 'set_o'
              ? 'bg-gradient-to-r from-[#FF8138] to-[#FF5D68] text-white shadow'
              : 'text-white/60 hover:text-white'
          }`}
        >
          <Archive className="w-3 h-3" />
          SET O ({setOUnSoldLog.length})
        </button>
      </div>

      {/* Scrollable Feed */}
      <div className="flex-1 overflow-y-auto max-h-[340px] lg:max-h-[410px] pr-1.5 space-y-2.5">
        {activeTab === 'timeline' ? (
          activity.length === 0 ? (
            <div className="text-center py-8 text-white/45 text-xs font-game">
              Waiting for the first bid...
            </div>
          ) : (
            activity.slice(0, 30).map((evt) => {
              const franchise = evt.franchiseId
                ? franchises.find((f) => f.id === evt.franchiseId)
                : undefined;
              const eventPlayer = evt.playerId
                ? playerMap.get(evt.playerId)
                : undefined;
              const isSold = evt.type === 'SOLD';
              const isUnsold = evt.type === 'UNSOLD';
              const isAiConsidering = evt.type === 'AI_CONSIDERING';
              const isPass = evt.type === 'PASS';
              const isSetCompleted =
                evt.type === 'SET_COMPLETED' || evt.type === 'AUCTION_COMPLETED';
              const isLatestBid = evt.id === latestBidId;
              const isPresence =
                evt.type === 'PARTICIPANT_JOINED' ||
                evt.type === 'PARTICIPANT_LEFT' ||
                evt.type === 'PARTICIPANT_RECONNECTED' ||
                evt.type === 'PARTICIPANT_DISCONNECTED';

              return (
                <div
                  key={evt.id}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    isLatestBid && franchise
                      ? 'bg-[#0C213E] border-2'
                      : isLatestBid
                      ? 'bg-[#B8F34A]/15 border-2 border-[#B8F34A] shadow-[0_0_12px_rgba(184,243,74,0.2)]'
                      : isSold
                      ? 'bg-[#B8F34A]/12 border-[#B8F34A]/40'
                      : isUnsold
                      ? 'bg-[#FF5D68]/12 border-[#FF5D68]/40'
                      : isSetCompleted
                      ? 'bg-[#FFC94A]/12 border-[#FFC94A]/45'
                      : isAiConsidering
                      ? 'bg-[#FFC94A]/8 border-[#FFC94A]/25'
                      : isPass
                      ? 'bg-[#091324]/75 border-white/8 opacity-80'
                      : isPresence
                      ? 'bg-[#35C5E8]/8 border-[#35C5E8]/25'
                      : 'bg-[#071B35]/70 border-white/8'
                  }`}
                  style={
                    isLatestBid && franchise
                      ? {
                          borderColor: franchise.primaryColor,
                          boxShadow: `0 0 14px ${franchise.primaryColor}45`,
                        }
                      : franchise && evt.type === 'BID'
                      ? { borderColor: `${franchise.primaryColor}45` }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {franchise && (
                        <FranchiseBadge
                          shortName={franchise.shortName}
                          primaryColor={franchise.primaryColor}
                          secondaryColor={franchise.secondaryColor}
                          textColor={franchise.textColor}
                          size="xs"
                        />
                      )}
                      <span className="font-game font-black text-xs text-white truncate">
                        {evt.actorName || franchise?.managerName || franchise?.shortName || 'AUCTIONEER'}
                      </span>
                      {(evt.isAi || franchise?.isAi) ? (
                        <span className="text-[8px] font-game font-black uppercase px-1 py-0.2 rounded bg-[#FF8138] text-[#071B35] shrink-0">
                          AI {evt.type === 'PASS' ? 'PASS' : evt.type === 'BID' ? 'BID' : ''}
                        </span>
                      ) : evt.type === 'BID' ? (
                        <span className="text-[8px] font-game font-black uppercase px-1 py-0.2 rounded bg-[#35C5E8] text-[#071B35] shrink-0">
                          HUMAN BID
                        </span>
                      ) : null}
                      {franchise && (
                        <span
                          className="text-[9px] font-game font-black px-1.5 py-0.2 rounded shrink-0"
                          style={{
                            backgroundColor: franchise.primaryColor,
                            color: franchise.textColor,
                          }}
                        >
                          {franchise.shortName}
                        </span>
                      )}
                      {isLatestBid && (
                        <span className="text-[8px] font-game font-black uppercase px-1.5 py-0.2 rounded bg-[#B8F34A] text-[#071B35]">
                          HIGHEST
                        </span>
                      )}
                      {evt.metadata?.milestoneCrores && (
                        <span className="text-[8px] font-game font-black uppercase px-1.5 py-0.2 rounded bg-[#FFC94A] text-[#071B35]">
                          ₹{evt.metadata.milestoneCrores}CR+
                        </span>
                      )}
                      {evt.metadata?.isBiddingWar && !evt.metadata?.milestoneCrores && (
                        <span className="text-[8px] font-game font-black uppercase px-1.5 py-0.2 rounded bg-[#FF5D68]/30 text-[#FF9CA3] border border-[#FF5D68]/50">
                          WAR
                        </span>
                      )}
                    </div>
                    <span className="font-numbers text-[10px] text-white/50 shrink-0">
                      {evt.sequenceInLot ? `#${evt.sequenceInLot} • ` : ''}
                      {evt.timestamp}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {eventPlayer && (
                      <div className="w-7 h-8 rounded-md bg-[#071B35] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center">
                        <CartoonPlayerArt
                          name={eventPlayer.name}
                          role={eventPlayer.role}
                          playerCode={eventPlayer.playerCode}
                          playerTier={eventPlayer.playerTier}
                          cappedStatus={eventPlayer.cappedStatus}
                          avatarConfig={eventPlayer.avatarConfig}
                          accentColor={eventPlayer.accentColor}
                          size="xs"
                          isOverseas={eventPlayer.isOverseas}
                        />
                      </div>
                    )}
                    <p className="text-[11px] font-game text-white/80 leading-snug">
                      {evt.message}
                    </p>
                  </div>

                  {evt.type === 'BID' && evt.amount && (
                    <div className="mt-1 flex items-center justify-between text-[10px] font-numbers">
                      <span className="text-white/50">
                        {evt.previousAmount
                          ? `Prev: ${formatCrores(evt.previousAmount)}`
                          : 'Opening Bid'}
                      </span>
                      <span className="font-black text-[#B8F34A]">
                        Bid: {formatCrores(evt.amount)}
                      </span>
                    </div>
                  )}

                  {evt.metadata?.reasons && evt.metadata.reasons.length > 0 && (
                    <div className="mt-1.5 pt-1 border-t border-white/10 text-[9px] font-game text-[#35C5E8]/85 leading-snug space-y-1">
                      <div className="flex items-center justify-between gap-1 text-white/50">
                        <span className="uppercase font-black text-[#FFC94A] truncate">
                          {evt.metadata.personalityName ??
                            (evt.metadata.priorityTier
                              ? evt.metadata.priorityTier.replace('_', ' ')
                              : 'AI INSIGHT')}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {evt.metadata.franchiseValueScore !== undefined && (
                            <span className="font-numbers">
                              Fit {evt.metadata.franchiseValueScore}/100
                            </span>
                          )}
                          {evt.metadata.reasons.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedEventId((curr) =>
                                  curr === evt.id ? null : evt.id
                                )
                              }
                              className="text-[#35C5E8] hover:underline font-bold cursor-pointer"
                            >
                              {expandedEventId === evt.id ? 'Less' : 'Why?'}
                            </button>
                          )}
                        </div>
                      </div>
                      {expandedEventId === evt.id ? (
                        <ul className="space-y-0.5 text-white/75">
                          {evt.metadata.reasons.map((r, idx) => (
                            <li key={idx}>• {r}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="line-clamp-2">{evt.metadata.reasons[0]}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )
        ) : activeTab === 'sold' ? (
          soldEntries.length === 0 ? (
            <div className="text-center py-8 text-white/45 text-xs font-game">
              No players sold yet in this session.
            </div>
          ) : (
            soldEntries.map((item) => (
              <button
                key={`${item.franchise.id}-${item.player.id}`}
                type="button"
                onClick={() => onInspectPlayer?.(item.player)}
                className="w-full p-2.5 rounded-xl bg-[#071B35]/80 border border-white/10 hover:border-[#35C5E8]/45 flex items-center justify-between gap-2.5 cursor-pointer text-left transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-9 rounded-lg bg-[#101C32] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center">
                    <CartoonPlayerArt
                      name={item.player.name}
                      role={item.player.role}
                      playerCode={item.player.playerCode}
                      playerTier={item.player.playerTier}
                      cappedStatus={item.player.cappedStatus}
                      avatarConfig={item.player.avatarConfig}
                      accentColor={item.player.accentColor}
                      size="xs"
                      isOverseas={item.player.isOverseas}
                    />
                  </div>
                  <div className="min-w-0">
                    <span className="font-game font-black text-xs text-white truncate block">
                      {item.player.name}
                    </span>
                    <span className="text-[10px] text-white/60 font-game">
                      {item.franchise.shortName} • {item.player.role}
                    </span>
                  </div>
                </div>
                <span className="font-numbers font-black text-xs text-[#B8F34A] shrink-0">
                  {formatCrores(item.price)}
                </span>
              </button>
            ))
          )
        ) : setOUnSoldLog.length === 0 ? (
          <div className="text-center py-8 px-3 text-white/45 text-xs font-game">
            Set O starts empty. Capped main-pool players marked Unsold appear here automatically.
          </div>
        ) : (
          setOUnSoldLog.map((entry) => {
            const p = playerMap.get(entry.playerId);
            return (
              <button
                key={entry.playerId}
                type="button"
                onClick={() => p && onInspectPlayer?.(p)}
                className="w-full p-2.5 rounded-xl bg-[#FF5D68]/10 border border-[#FF5D68]/35 hover:border-[#FF5D68] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {p && (
                    <div className="w-8 h-9 rounded-lg bg-[#071B35] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center">
                      <CartoonPlayerArt
                        name={p.name}
                        role={p.role}
                        playerCode={p.playerCode}
                        playerTier={p.playerTier}
                        cappedStatus={p.cappedStatus}
                        avatarConfig={p.avatarConfig}
                        accentColor="#FF5D68"
                        size="xs"
                        isOverseas={p.isOverseas}
                      />
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="font-game font-black text-xs text-white truncate block">
                      {entry.playerName}
                    </span>
                    <span className="text-[10px] text-white/65 font-game block">
                      {entry.playerCode} • Set {entry.originalSet} • {entry.primaryRole}
                    </span>
                  </div>
                </div>
                <span className="font-numbers font-black text-xs text-[#FFC94A] shrink-0">
                  {formatCrores(entry.basePrice)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
