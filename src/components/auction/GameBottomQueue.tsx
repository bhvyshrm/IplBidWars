'use client';

import React, { useMemo, useState } from 'react';
import { ListOrdered, Search, X } from 'lucide-react';
import type { Player } from '@/lib/types';
import type { AuctionPlayerState } from '@/lib/realtime/auction-types';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { formatCrores } from '@/lib/utils';

interface GameBottomQueueProps {
  playersCatalog: Player[];
  playerStates: AuctionPlayerState[];
  activePlayerId: string;
  currentSetCode?: string | null;
  onInspectPlayer: (player: Player) => void;
}

export function GameBottomQueue({
  playersCatalog,
  playerStates,
  activePlayerId,
  currentSetCode,
  onInspectPlayer,
}: GameBottomQueueProps) {
  const [showPoolModal, setShowPoolModal] = useState(false);
  const [poolSearch, setPoolSearch] = useState('');
  const [poolPage, setPoolPage] = useState(1);

  const statusById = useMemo(
    () => new Map(playerStates.map((ps) => [ps.id, ps])),
    [playerStates]
  );

  // Scope live horizontal queue strictly to the active set so sets are never mixed
  const activeSetQueue = useMemo(() => {
    if (!currentSetCode) return playersCatalog;
    const normalized = currentSetCode.trim().toUpperCase();
    const filtered = playersCatalog.filter(
      (p) => (p.setCode ?? '').toUpperCase() === normalized
    );
    return filtered.length > 0 ? filtered : playersCatalog;
  }, [playersCatalog, currentSetCode]);

  // Windowed slice around current player so catalogs render smoothly at 60fps
  const activeIdx = Math.max(
    0,
    activeSetQueue.findIndex((p) => p.id === activePlayerId)
  );
  const windowStart = Math.max(0, activeIdx - 2);
  const windowEnd = Math.min(activeSetQueue.length, activeIdx + 20);
  const visibleSlice = activeSetQueue.slice(windowStart, windowEnd);

  const filteredPool = useMemo(() => {
    const q = poolSearch.trim().toLowerCase();
    if (!q) return playersCatalog;
    return playersCatalog.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.playerCode ?? '').toLowerCase().includes(q) ||
        (p.setCode ?? '').toLowerCase() === q ||
        p.role.toLowerCase().includes(q)
    );
  }, [playersCatalog, poolSearch]);

  const pageSize = 24;
  const totalPages = Math.max(1, Math.ceil(filteredPool.length / pageSize));
  const pagedPool = filteredPool.slice(
    (poolPage - 1) * pageSize,
    poolPage * pageSize
  );

  return (
    <>
      <footer
        aria-label="Upcoming Players Strip"
        className="w-full bg-[#071B35]/95 border-t border-[#35C5E8]/25 px-3 sm:px-6 py-2.5 backdrop-blur-md select-none"
      >
        <div className="max-w-7xl mx-auto flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2.5 pr-4 border-r border-white/12 shrink-0">
            <ListOrdered className="w-4 h-4 text-[#FFC94A]" />
            <div>
              <span className="font-game font-black text-xs text-white uppercase block leading-none">
                {currentSetCode ? `SET ${currentSetCode} QUEUE` : 'UPCOMING LOTS'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPoolPage(1);
                  setShowPoolModal(true);
                }}
                className="text-[10px] font-game text-[#35C5E8] hover:underline cursor-pointer"
              >
                Browse all {playersCatalog.length} players
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1 w-full">
            {visibleSlice.map((p, offset) => {
              const absoluteIdx = windowStart + offset;
              const pState = statusById.get(p.id);
              const lotStatus = pState?.status ?? p.status;
              const isCurrent = p.id === activePlayerId;

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onInspectPlayer(p)}
                  className={`flex items-center gap-2.5 p-2 sm:p-2.5 rounded-2xl transition-all cursor-pointer shrink-0 border text-left ${
                    isCurrent
                      ? 'bg-gradient-to-r from-[#173A5E] to-[#0D243F] border-2 border-[#B8F34A] shadow-[0_0_15px_rgba(184,243,74,0.3)] z-10'
                      : lotStatus === 'SOLD' || lotStatus === 'UNSOLD'
                      ? 'bg-[#0B1628]/65 border-white/8 opacity-65 hover:opacity-100'
                      : 'bg-[#0E2038]/80 border-white/10 hover:border-[#35C5E8]/55 hover:bg-[#132A4A]'
                  }`}
                >
                  <div className="w-9 h-10 sm:w-10 sm:h-11 rounded-xl bg-[#071B35] border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
                    <CartoonPlayerArt
                      name={p.name}
                      role={p.role}
                      playerCode={p.playerCode}
                      playerTier={p.playerTier}
                      cappedStatus={p.cappedStatus}
                      avatarConfig={p.avatarConfig}
                      accentColor={p.accentColor}
                      size="sm"
                      isOverseas={p.isOverseas}
                    />
                  </div>

                  <div className="flex flex-col min-w-0 pr-1">
                    <div className="flex items-center gap-1.5">
                      {isCurrent ? (
                        <span className="font-game font-black text-[9px] uppercase px-1.5 py-0.2 rounded bg-[#B8F34A] text-[#071B35]">
                          UP NOW
                        </span>
                      ) : lotStatus === 'SOLD' ? (
                        <span className="font-game font-black text-[9px] uppercase px-1.5 py-0.2 rounded bg-[#B8F34A]/20 text-[#B8F34A]">
                          SOLD
                        </span>
                      ) : lotStatus === 'UNSOLD' ? (
                        <span className="font-game font-black text-[9px] uppercase px-1.5 py-0.2 rounded bg-[#FF5D68]/20 text-[#FF5D68]">
                          UNSOLD
                        </span>
                      ) : (
                        <span className="font-numbers text-[9px] text-white/45">
                          #{absoluteIdx + 1}
                        </span>
                      )}
                      <span className="font-numbers font-bold text-[10px] text-[#FFC94A]">
                        {pState?.soldPrice
                          ? formatCrores(pState.soldPrice)
                          : formatCrores(p.basePrice)}
                      </span>
                    </div>

                    <span
                      className={`font-game font-black text-xs sm:text-sm tracking-wide truncate max-w-[125px] uppercase leading-tight mt-0.5 ${
                        isCurrent ? 'text-white' : 'text-white/85'
                      }`}
                    >
                      {p.name}
                    </span>

                    <span className="text-[10px] font-game text-[#35C5E8] uppercase font-bold leading-none mt-0.5">
                      {p.setCode ? `Set ${p.setCode} • ` : ''}
                      {p.role}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </footer>

      {/* Paginated Full Catalog Browser Modal */}
      {showPoolModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#050E1D]/85 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Full Auction Player Pool"
        >
          <div className="w-full max-w-3xl game-card-elevated border-2 border-[#35C5E8]/60 overflow-hidden max-h-[88vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#071B35] border-b border-white/15 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl uppercase tracking-wide text-white">
                  AUCTION POOL ({filteredPool.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPoolModal(false)}
                className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Close pool browser"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 border-b border-white/10 bg-[#071B35]/70">
              <div className="relative">
                <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={poolSearch}
                  onChange={(e) => {
                    setPoolSearch(e.target.value);
                    setPoolPage(1);
                  }}
                  placeholder="Search by player name, ID (e.g. IPL-A-001), set, or role..."
                  className="w-full bg-[#101C32] border border-white/15 rounded-xl pl-10 pr-3 py-2 text-xs font-game text-white placeholder:text-white/40 outline-none focus:border-[#35C5E8]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {pagedPool.map((p) => {
                const pState = statusById.get(p.id);
                const lotStatus = pState?.status ?? p.status;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setShowPoolModal(false);
                      onInspectPlayer(p);
                    }}
                    className="p-2.5 rounded-xl bg-[#071B35]/90 border border-white/15 hover:border-[#35C5E8] flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-10 rounded-lg bg-[#101C32] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center">
                        <CartoonPlayerArt
                          name={p.name}
                          role={p.role}
                          playerCode={p.playerCode}
                          playerTier={p.playerTier}
                          cappedStatus={p.cappedStatus}
                          avatarConfig={p.avatarConfig}
                          accentColor={p.accentColor}
                          size="xs"
                          isOverseas={p.isOverseas}
                        />
                      </div>
                      <div className="min-w-0">
                        <span className="font-game font-black text-xs text-white truncate block">
                          {p.name}
                        </span>
                        <span className="text-[10px] font-game text-white/60 block">
                          {p.playerCode ?? ''} • Set {p.setCode} • {p.role}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-numbers font-black text-xs text-[#FFC94A] block">
                        {formatCrores(pState?.soldPrice ?? p.basePrice)}
                      </span>
                      <span className="text-[9px] font-game uppercase text-white/55">
                        {lotStatus}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="px-4 py-2.5 bg-[#051225] border-t border-white/15 flex items-center justify-between text-xs font-game">
              <span className="text-white/60">
                Page {poolPage} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={poolPage <= 1}
                  onClick={() => setPoolPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg bg-[#101C32] border border-white/15 disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={poolPage >= totalPages}
                  onClick={() => setPoolPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded-lg bg-[#101C32] border border-white/15 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
