'use client';

import React, { useEffect, useRef } from 'react';
import { ListOrdered } from 'lucide-react';
import type { Player } from '@/lib/types';
import type { AuctionPlayerState } from '@/lib/realtime/auction-types';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { formatCrores } from '@/lib/utils';

interface GameBottomQueueProps {
  playersCatalog: Player[];
  playerStates: AuctionPlayerState[];
  activePlayerId: string;
  onInspectPlayer: (player: Player) => void;
}

export function GameBottomQueue({
  playersCatalog,
  playerStates,
  activePlayerId,
  onInspectPlayer,
}: GameBottomQueueProps) {
  const activeCardRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeCardRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activePlayerId]);

  const statusById = new Map(playerStates.map((ps) => [ps.id, ps]));

  return (
    <footer
      aria-label="Upcoming Players Strip"
      className="w-full bg-[#071B35]/95 border-t-2 border-[#35C5E8]/30 px-2.5 sm:px-6 py-2 backdrop-blur-md select-none"
    >
      <div className="max-w-7xl mx-auto flex items-center gap-3">
        <div className="hidden sm:flex items-center gap-2 pr-3 border-r border-white/15 shrink-0">
          <ListOrdered className="w-4 h-4 text-[#FFC94A]" />
          <div>
            <span className="font-game font-black text-xs text-white uppercase block leading-none">
              UPCOMING LOTS
            </span>
            <span className="text-[10px] font-game text-[#35C5E8]">
              Tap any player for profile
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1 w-full">
          {playersCatalog.map((p, idx) => {
            const pState = statusById.get(p.id);
            const lotStatus = pState?.status ?? p.status;
            const isCurrent = p.id === activePlayerId;

            return (
              <button
                key={p.id}
                ref={isCurrent ? activeCardRef : undefined}
                type="button"
                onClick={() => onInspectPlayer(p)}
                className={`flex items-center gap-2 p-1.5 sm:p-2 rounded-2xl transition-all cursor-pointer shrink-0 border-2 text-left ${
                  isCurrent
                    ? 'bg-gradient-to-r from-[#173A5E] to-[#0D243F] border-[#B8F34A] shadow-[0_0_15px_rgba(184,243,74,0.35)] z-10'
                    : lotStatus === 'SOLD' || lotStatus === 'UNSOLD'
                    ? 'bg-[#0B1628]/70 border-white/10 opacity-70 hover:opacity-100'
                    : 'bg-[#0E2038]/85 border-white/12 hover:border-[#35C5E8]/60 hover:bg-[#132A4A]'
                }`}
              >
                <div className="w-9 h-10 sm:w-10 sm:h-11 rounded-xl bg-[#071B35] border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
                  <CartoonPlayerArt
                    name={p.name}
                    role={p.role}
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
                        #{idx + 1}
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
                    {p.role}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </footer>
  );
}
