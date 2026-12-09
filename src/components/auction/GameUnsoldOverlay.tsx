'use client';

import React from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import type { Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { useAudio } from '@/context/AudioContext';

interface GameUnsoldOverlayProps {
  player: Player;
  canControlLot: boolean;
  onNextPlayer: () => void;
  onReAuction: () => void;
  onDismiss?: () => void;
}

export function GameUnsoldOverlay({
  player,
  canControlLot,
  onNextPlayer,
  onReAuction,
  onDismiss,
}: GameUnsoldOverlayProps) {
  const { playSound } = useAudio();
  const isUncapped = player.cappedStatus === 'Uncapped';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pt-12 overflow-y-auto bg-[#071B35]/85 backdrop-blur-md animate-in fade-in duration-200 select-none">
      <div className="relative w-full max-w-md game-card p-6 sm:p-8 text-center border-4 border-[#FF5D68] shadow-[0_20px_80px_rgba(255,93,104,0.4)] z-10 flex flex-col items-center">
        <div className="absolute -top-7 sm:-top-8 z-30 animate-unsold-slam pointer-events-none">
          <div className="px-6 py-2 rounded-2xl bg-[#FF5D68] border-4 border-white shadow-[0_8px_25px_rgba(0,0,0,0.8)] transform rotate-12">
            <span
              className="font-display text-4xl sm:text-5xl text-white font-black tracking-widest uppercase drop-shadow"
              style={{ WebkitTextStroke: '1.5px #7F1D1D' }}
            >
              UNSOLD!
            </span>
          </div>
        </div>

        <div className="mt-4 mb-3 opacity-85">
          <CartoonPlayerArt
            name={player.name}
            role={player.role}
            playerCode={player.playerCode}
            playerTier={player.playerTier}
            cappedStatus={player.cappedStatus}
            avatarConfig={player.avatarConfig}
            accentColor="#FF5D68"
            size="md"
            isOverseas={player.isOverseas}
          />
        </div>

        <h3 className="font-display text-3xl sm:text-4xl text-white font-bold tracking-wide uppercase leading-tight mb-1">
          {player.name}
        </h3>
        <p className="font-game text-xs text-white/60 uppercase tracking-wider mb-2">
          {player.playerCode ? `${player.playerCode} • ` : ''}
          {player.setCode ? `Set ${player.setCode} • ` : ''}
          {player.role} • Base Price: {formatCrores(player.basePrice)}
        </p>
        <p className="font-game text-xs text-[#FF9CA3] bg-[#FF5D68]/15 border border-[#FF5D68]/40 px-3 py-1.5 rounded-xl mb-5">
          {isUncapped
            ? 'No qualifying bids. Uncapped players are excluded from Set O per auction rules.'
            : `No qualifying bids. Recorded in Set O (${player.playerCode ?? 'Original Set'} preserved).`}
        </p>

        {canControlLot ? (
          <div className="grid grid-cols-2 gap-2.5 w-full">
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                onReAuction();
              }}
              className="arcade-btn arcade-btn-dark py-3 px-3 text-xs sm:text-sm flex items-center justify-center gap-1.5 text-white/90"
            >
              <RotateCcw className="w-4 h-4 text-[#FFC94A]" />
              <span>RE-AUCTION</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                onNextPlayer();
              }}
              className="arcade-btn arcade-btn-orange py-3 px-3 text-xs sm:text-sm flex items-center justify-center gap-1.5"
            >
              <span>NEXT PLAYER</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="w-full space-y-2">
            <p className="font-game text-xs text-white/75 bg-[#071B35] border border-white/15 rounded-xl py-2.5 px-4">
              Waiting for host to continue...
            </p>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="text-xs font-game text-[#35C5E8] hover:underline cursor-pointer"
              >
                Hide overlay to view scoreboard
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
