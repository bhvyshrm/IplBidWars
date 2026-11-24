'use client';

import React from 'react';
import { Player, Franchise } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { ArrowRight } from 'lucide-react';
import { useAudio } from '@/context/AudioContext';

interface GameSoldOverlayProps {
  player: Player;
  soldPrice: number;
  winningFranchise: Franchise;
  onNextPlayer: () => void;
}

export function GameSoldOverlay({
  player,
  soldPrice,
  winningFranchise,
  onNextPlayer,
}: GameSoldOverlayProps) {
  const { playSound } = useAudio();

  const handleNext = () => {
    playSound('button-click');
    onNextPlayer();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071B35]/85 backdrop-blur-md animate-in fade-in duration-200 select-none">
      {/* Celebration Backdrop Burst */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[650px] h-[650px] bg-[#B8F34A]/20 blur-[120px] rounded-full" />
        {/* Floating confetti shapes */}
        {Array.from({ length: 24 }).map((_, i) => (
          <div
            key={i}
            className="absolute w-3 h-3 rounded-sm animate-bounce"
            style={{
              top: `${15 + ((i * 19) % 70)}%`,
              left: `${10 + ((i * 23) % 80)}%`,
              backgroundColor: i % 3 === 0 ? '#B8F34A' : i % 2 === 0 ? '#FF8138' : '#FFC94A',
              animationDuration: `${1.5 + (i % 3) * 0.5}s`,
            }}
          />
        ))}
      </div>

      <div className="relative w-full max-w-lg game-card-elevated p-6 sm:p-8 text-center border-4 border-[#B8F34A] shadow-[0_20px_80px_rgba(184,243,74,0.4)] z-10 flex flex-col items-center">
        {/* GIANT ANIMATED RUBBER STAMP: SOLD */}
        <div className="absolute -top-7 sm:-top-9 z-30 animate-sold-slam pointer-events-none">
          <div className="px-6 py-2 rounded-2xl bg-[#B8F34A] border-4 border-white shadow-[0_8px_25px_rgba(0,0,0,0.8)] transform -rotate-12">
            <span
              className="font-display text-4xl sm:text-6xl text-[#071B35] font-black tracking-widest uppercase drop-shadow"
              style={{ WebkitTextStroke: '1.5px #071B35' }}
            >
              SOLD!
            </span>
          </div>
        </div>

        {/* Player Presentation */}
        <div className="mt-4 mb-3">
          <CartoonPlayerArt
            name={player.name}
            role={player.role}
            accentColor={player.accentColor}
            size="md"
            isOverseas={player.isOverseas}
          />
        </div>

        <h3 className="font-display text-3xl sm:text-4xl text-white font-bold tracking-wide uppercase leading-tight mb-1">
          {player.name}
        </h3>
        <p className="font-game text-xs text-[#35C5E8] uppercase tracking-wider mb-4">
          {player.role} • {player.nationality}
        </p>

        {/* Winning Franchise Box */}
        <div className="w-full bg-[#071B35] border-2 border-white/20 rounded-2xl p-4 flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 truncate">
            <FranchiseBadge
              shortName={winningFranchise.shortName}
              primaryColor={winningFranchise.primaryColor}
              secondaryColor={winningFranchise.secondaryColor}
              size="md"
              isActive={true}
            />
            <div className="text-left truncate">
              <span className="text-[10px] font-game font-bold text-white/60 uppercase block">
                ACQUIRED BY
              </span>
              <span className="font-game font-black text-sm sm:text-base text-white uppercase truncate block">
                {winningFranchise.name}
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="text-[10px] font-game font-bold text-white/60 uppercase block">
              FINAL HAMMER PRICE
            </span>
            <span className="font-numbers font-black text-lg sm:text-2xl text-[#B8F34A]">
              {formatCrores(soldPrice)}
            </span>
          </div>
        </div>

        {/* Action Button: NEXT PLAYER */}
        <button
          onClick={handleNext}
          className="arcade-btn arcade-btn-green w-full py-3.5 sm:py-4 px-6 text-base sm:text-lg flex items-center justify-center gap-2.5 tracking-wider"
        >
          <span>CONTINUE TO NEXT PLAYER</span>
          <ArrowRight className="w-5 h-5 text-[#071B35]" />
        </button>
      </div>
    </div>
  );
}
