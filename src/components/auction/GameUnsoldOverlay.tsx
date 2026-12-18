'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock, RotateCcw } from 'lucide-react';
import type { Player } from '@/lib/types';
import { UNSOLD_TRANSITION_DURATION_MS } from '@/lib/auction-rules';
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
  const [remainingMs, setRemainingMs] = useState<number>(
    UNSOLD_TRANSITION_DURATION_MS
  );
  const cancelledRef = useRef<boolean>(false);
  const completedLotRef = useRef<string | null>(null);
  const onNextPlayerRef = useRef(onNextPlayer);

  useEffect(() => {
    onNextPlayerRef.current = onNextPlayer;
  }, [onNextPlayer]);

  useEffect(() => {
    cancelledRef.current = false;
    completedLotRef.current = null;
    setRemainingMs(UNSOLD_TRANSITION_DURATION_MS);

    const startedAt = Date.now();
    const interval = setInterval(() => {
      if (cancelledRef.current) {
        clearInterval(interval);
        return;
      }
      const elapsed = Date.now() - startedAt;
      const nextRemaining = Math.max(
        0,
        UNSOLD_TRANSITION_DURATION_MS - elapsed
      );
      setRemainingMs(nextRemaining);

      if (nextRemaining <= 0) {
        clearInterval(interval);
        if (
          canControlLot &&
          !cancelledRef.current &&
          completedLotRef.current !== player.id
        ) {
          completedLotRef.current = player.id;
          onNextPlayerRef.current();
        }
      }
    }, 100);

    return () => {
      clearInterval(interval);
    };
  }, [player.id, canControlLot]);

  const secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
  const progressPct = Math.max(
    0,
    Math.min(100, (remainingMs / UNSOLD_TRANSITION_DURATION_MS) * 100)
  );

  return (
    <div
      data-testid="unsold-spotlight-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 pt-10 sm:pt-12 landscape:p-3 landscape:pt-6 overflow-y-auto bg-[#071B35]/88 backdrop-blur-md animate-in fade-in duration-200 select-none"
    >
      <div className="relative w-full max-w-md landscape:max-w-xl game-card p-5 sm:p-7 landscape:p-4 text-center border-4 border-[#FF5D68] shadow-[0_20px_80px_rgba(255,93,104,0.4)] z-10 flex flex-col items-center">
        <div className="absolute -top-7 sm:-top-8 landscape:-top-5 z-30 animate-unsold-slam pointer-events-none">
          <div className="px-6 py-1.5 sm:py-2 landscape:px-4 landscape:py-1 rounded-2xl bg-[#FF5D68] border-4 border-white shadow-[0_8px_25px_rgba(0,0,0,0.8)] transform rotate-12">
            <span
              className="font-display text-4xl sm:text-5xl landscape:text-3xl text-white font-black tracking-widest uppercase drop-shadow"
              style={{ WebkitTextStroke: '1.5px #7F1D1D' }}
            >
              UNSOLD!
            </span>
          </div>
        </div>

        <div className="mt-3 mb-2 landscape:mt-2 landscape:mb-1 landscape:scale-90 opacity-85">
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

        <h3 className="font-display text-2xl sm:text-4xl landscape:text-2xl text-white font-bold tracking-wide uppercase leading-tight mb-1">
          {player.name}
        </h3>
        <p className="font-game text-xs text-white/75 uppercase tracking-wider mb-2">
          {player.playerCode ? `${player.playerCode} • ` : ''}
          {player.setCode ? `Set ${player.setCode} • ` : ''}
          {player.role} • Base Price:{' '}
          <span className="text-[#FFC94A] font-numbers font-bold">
            {formatCrores(player.basePrice)}
          </span>
        </p>
        <p className="font-game text-xs text-[#FF9CA3] bg-[#FF5D68]/15 border border-[#FF5D68]/40 px-3 py-1.5 rounded-xl mb-3 landscape:mb-2">
          {isUncapped
            ? 'No qualifying bids. Uncapped players are excluded from Set O per auction rules.'
            : `No qualifying bids. Recorded in Set O (${player.playerCode ?? 'Original Set'} preserved).`}
        </p>

        {/* Fast 2.5-Second Auto-Transition Bar */}
        <div
          data-testid="unsold-spotlight-countdown"
          className="w-full rounded-xl bg-[#071B35] border border-[#FF5D68]/40 p-2.5 mb-3 landscape:mb-2 space-y-1.5"
        >
          <div className="flex items-center justify-between text-xs font-game">
            <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#FF9CA3]">
              <Clock className="w-3.5 h-3.5" />
              {secondsLeft > 0
                ? `Next player in ${secondsLeft}s`
                : 'Advancing to next player...'}
            </span>
            <span className="font-numbers font-black text-white/80">
              {secondsLeft}s
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#FF5D68] rounded-full transition-all duration-100 ease-linear"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {canControlLot ? (
          <div className="grid grid-cols-2 gap-2.5 w-full">
            <button
              type="button"
              onClick={() => {
                cancelledRef.current = true;
                playSound('button-click');
                onReAuction();
              }}
              className="arcade-btn arcade-btn-dark py-2.5 px-3 text-xs sm:text-sm flex items-center justify-center gap-1.5 text-white/90"
            >
              <RotateCcw className="w-4 h-4 text-[#FFC94A]" />
              <span>RE-AUCTION</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (completedLotRef.current === player.id) return;
                cancelledRef.current = true;
                completedLotRef.current = player.id;
                playSound('button-click');
                onNextPlayer();
              }}
              className="arcade-btn arcade-btn-orange py-2.5 px-3 text-xs sm:text-sm flex items-center justify-center gap-1.5"
            >
              <span>NEXT PLAYER</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="w-full space-y-2">
            <p className="font-game text-xs text-white/75 bg-[#071B35] border border-white/15 rounded-xl py-2 px-4">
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
