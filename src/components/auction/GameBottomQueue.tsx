'use client';

import React from 'react';
import { Player } from '@/lib/types';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { formatCrores } from '@/lib/utils';
import { ListOrdered } from 'lucide-react';

interface GameBottomQueueProps {
  players: Player[];
  activePlayerId: string;
  onSelectPlayer: (player: Player) => void;
}

export function GameBottomQueue({
  players,
  activePlayerId,
  onSelectPlayer,
}: GameBottomQueueProps) {
  return (
    <div className="w-full bg-[#071B35]/95 border-t-2 border-[#35C5E8]/30 px-3 sm:px-6 py-2 backdrop-blur-md select-none">
      <div className="max-w-7xl mx-auto flex items-center gap-3">
        {/* Queue Header Pill */}
        <div className="flex items-center gap-2 pr-3 border-r border-white/15 shrink-0 hidden sm:flex">
          <ListOrdered className="w-4 h-4 text-[#FFC94A]" />
          <div>
            <span className="font-game font-black text-xs text-white uppercase block leading-none">
              PLAYER QUEUE
            </span>
            <span className="text-[9px] font-numbers text-[#35C5E8]">
              {players.length} CRICKETERS
            </span>
          </div>
        </div>

        {/* Horizontal Scrollable Strip of Player Cards */}
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1 w-full">
          {players.map((p, idx) => {
            const isCurrent = p.id === activePlayerId;

            return (
              <div
                key={p.id}
                onClick={() => onSelectPlayer(p)}
                className={`flex items-center gap-2 p-1.5 sm:p-2 rounded-2xl transition-all cursor-pointer shrink-0 border-2 ${
                  isCurrent
                    ? 'bg-gradient-to-r from-[#173A5E] to-[#0D243F] border-[#B8F34A] shadow-[0_0_15px_rgba(184,243,74,0.4)] scale-105 z-10'
                    : 'bg-[#0E2038]/80 border-white/10 hover:border-white/30 hover:bg-[#132A4A]'
                }`}
              >
                {/* Status Indicator */}
                <div className="flex flex-col items-center shrink-0">
                  {isCurrent ? (
                    <span className="font-game font-black text-[8px] sm:text-[9px] uppercase px-1.5 py-0.5 rounded-full bg-[#B8F34A] text-[#071B35] animate-pulse">
                      UP NOW
                    </span>
                  ) : (
                    <span className="font-numbers text-[9px] text-white/40">
                      #{idx + 1}
                    </span>
                  )}
                </div>

                {/* Cartoon Thumbnail Avatar */}
                <div className="w-9 h-11 sm:w-10 sm:h-12 rounded-xl bg-[#071B35] border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
                  <CartoonPlayerArt
                    name={p.name}
                    role={p.role}
                    accentColor={p.accentColor}
                    size="sm"
                    isOverseas={p.isOverseas}
                  />
                </div>

                {/* Player Metadata */}
                <div className="flex flex-col text-left pr-1.5">
                  <span
                    className={`font-game font-black text-xs sm:text-sm tracking-wide truncate max-w-[110px] sm:max-w-[130px] uppercase leading-tight ${
                      isCurrent ? 'text-white' : 'text-white/80'
                    }`}
                  >
                    {p.name}
                  </span>
                  <div className="flex items-center gap-1.5 text-[9px] sm:text-[10px] font-game mt-0.5">
                    <span className="text-[#35C5E8] uppercase font-bold">
                      {p.role}
                    </span>
                    <span className="text-white/40">•</span>
                    <span className="font-numbers font-bold text-[#FFC94A]">
                      {formatCrores(p.basePrice)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
