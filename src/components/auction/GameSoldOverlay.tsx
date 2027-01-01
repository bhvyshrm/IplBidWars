'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Sparkles, Star, Wallet } from 'lucide-react';
import type { Player } from '@/lib/types';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { SOLD_SPOTLIGHT_DURATION_MS } from '@/lib/auction-rules';
import { buildPlayerHighlights } from '@/lib/pool-briefing';
import { formatCrores } from '@/lib/utils';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { useAudio } from '@/context/AudioContext';

interface GameSoldOverlayProps {
  player: Player;
  soldPrice: number;
  winningFranchise: AuctionFranchiseState;
  isUserWinner: boolean;
  canControlLot: boolean;
  onNextPlayer: () => void;
  onDismiss?: () => void;
}

export function GameSoldOverlay({
  player,
  soldPrice,
  winningFranchise,
  isUserWinner,
  canControlLot,
  onNextPlayer,
  onDismiss,
}: GameSoldOverlayProps) {
  const { playSound } = useAudio();
  const [remainingMs, setRemainingMs] = useState<number>(
    SOLD_SPOTLIGHT_DURATION_MS
  );
  const completedLotRef = useRef<string | null>(null);
  const onNextPlayerRef = useRef(onNextPlayer);

  useEffect(() => {
    onNextPlayerRef.current = onNextPlayer;
  }, [onNextPlayer]);

  const highlights = useMemo(() => {
    const items = buildPlayerHighlights(player);
    if (player.pricingReason && items.length < 3) {
      return [...items, player.pricingReason];
    }
    return items;
  }, [player]);

  useEffect(() => {
    completedLotRef.current = null;
    setRemainingMs(SOLD_SPOTLIGHT_DURATION_MS);

    const startedAt = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const nextRemaining = Math.max(0, SOLD_SPOTLIGHT_DURATION_MS - elapsed);
      setRemainingMs(nextRemaining);

      if (nextRemaining <= 0) {
        clearInterval(interval);
        if (canControlLot && completedLotRef.current !== player.id) {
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
    Math.min(100, (remainingMs / SOLD_SPOTLIGHT_DURATION_MS) * 100)
  );

  const confettiPieces = useMemo(() => {
    const palette = [
      winningFranchise.primaryColor,
      winningFranchise.secondaryColor,
      '#B8F34A',
      '#FFC94A',
      '#35C5E8',
    ];
    return Array.from({ length: 16 }, (_, idx) => {
      const angle = (idx / 16) * Math.PI * 2;
      const dist = 120 + (idx % 3) * 48;
      return {
        id: idx,
        color: palette[idx % palette.length],
        x: `${Math.round(Math.cos(angle) * dist)}px`,
        y: `${Math.round(Math.sin(angle) * dist - 20)}px`,
        rot: `${(idx % 2 === 0 ? 1 : -1) * (180 + (idx * 23) % 180)}deg`,
        delay: `${(idx % 4) * 0.04}s`,
        size: idx % 3 === 0 ? 'w-2.5 h-2.5 rounded-full' : 'w-3 h-1.5 rounded-sm',
      };
    });
  }, [winningFranchise.primaryColor, winningFranchise.secondaryColor]);

  return (
    <div
      data-testid="sold-spotlight-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 pt-10 sm:pt-12 landscape:p-3 landscape:pt-6 overflow-y-auto bg-[#071B35]/88 backdrop-blur-md animate-in fade-in duration-200 select-none"
    >
      {/* Lightweight one-shot celebratory confetti burst (never blocks clicks) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden z-20"
      >
        {confettiPieces.map((piece) => (
          <span
            key={piece.id}
            className={`absolute ${piece.size} animate-confetti-burst`}
            style={
              {
                backgroundColor: piece.color,
                '--burst-x': piece.x,
                '--burst-y': piece.y,
                '--burst-rot': piece.rot,
                '--burst-delay': piece.delay,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div
        className="relative w-full max-w-lg landscape:max-w-2xl game-card-elevated p-5 sm:p-7 landscape:p-4 text-center border-4 z-10 flex flex-col items-center animate-lot-enter"
        style={{
          borderColor: winningFranchise.primaryColor,
          boxShadow: `0 20px 80px ${winningFranchise.primaryColor}66`,
        }}
      >
        {/* Animated Rubber Stamp */}
        <div className="absolute -top-7 sm:-top-9 landscape:-top-5 z-30 animate-stamp-slam pointer-events-none">
          <div
            className="px-6 py-1.5 sm:py-2 landscape:px-4 landscape:py-1 rounded-2xl border-4 shadow-[0_8px_25px_rgba(0,0,0,0.8)]"
            style={{
              backgroundColor: winningFranchise.primaryColor,
              borderColor: winningFranchise.secondaryColor,
            }}
          >
            <span
              className="font-display text-4xl sm:text-5xl landscape:text-3xl font-black tracking-widest uppercase drop-shadow"
              style={{
                color: winningFranchise.textColor,
              }}
            >
              SOLD!
            </span>
          </div>
        </div>

        <div className="w-full flex flex-col landscape:flex-row landscape:items-center landscape:gap-4 mt-3 landscape:mt-2">
          {/* Left / Top: Avatar + Name + Rating */}
          <div className="flex flex-col items-center landscape:w-5/12 landscape:border-r landscape:border-white/10 landscape:pr-4">
            <div className="mb-2 landscape:mb-1.5 landscape:scale-90">
              <CartoonPlayerArt
                name={player.name}
                role={player.role}
                playerCode={player.playerCode}
                playerTier={player.playerTier}
                cappedStatus={player.cappedStatus}
                avatarConfig={player.avatarConfig}
                accentColor={player.accentColor}
                size="md"
                isOverseas={player.isOverseas}
              />
            </div>

            {isUserWinner && (
              <div className="mb-1.5 px-3 py-0.5 rounded-full bg-[#B8F34A]/20 border border-[#B8F34A] text-[#B8F34A] font-game font-black text-[11px] uppercase inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                ADDED TO YOUR SQUAD!
              </div>
            )}

            <h3 className="font-display text-2xl sm:text-4xl landscape:text-2xl text-white font-bold tracking-wide uppercase leading-tight mb-1">
              {player.name}
            </h3>

            <div className="flex flex-wrap items-center justify-center gap-1.5 mb-2.5 landscape:mb-1">
              <span className="font-game text-xs text-[#35C5E8] uppercase tracking-wider">
                {player.playerCode ? `${player.playerCode} • ` : ''}
                {player.role} • {player.nationality}
              </span>
              <span
                data-testid="sold-spotlight-rating"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFC94A]/20 border border-[#FFC94A]/60 text-[#FFC94A] font-numbers font-black text-xs"
              >
                <Star className="w-3 h-3 fill-[#FFC94A]" />
                OVR {player.playerRating}
              </span>
            </div>
          </div>

          {/* Right / Bottom: Franchise, Final Price, Remaining Purse & Highlight */}
          <div className="flex-1 flex flex-col gap-2.5 landscape:gap-2">
            <div
              className="w-full bg-[#071B35] border-2 rounded-2xl p-3.5 sm:p-4 landscape:p-3 flex items-center justify-between gap-3 animate-lot-enter"
              style={{
                borderColor: winningFranchise.secondaryColor,
                animationDelay: '110ms',
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FranchiseBadge
                  shortName={winningFranchise.shortName}
                  primaryColor={winningFranchise.primaryColor}
                  secondaryColor={winningFranchise.secondaryColor}
                  textColor={winningFranchise.textColor}
                  size="md"
                  isActive={true}
                />
                <div className="text-left min-w-0">
                  <span className="text-[10px] font-game font-bold text-white/60 uppercase block">
                    WINNING FRANCHISE
                  </span>
                  <span className="font-game font-black text-sm sm:text-base text-white uppercase truncate block">
                    {winningFranchise.name} ({winningFranchise.shortName})
                  </span>
                  {winningFranchise.managerName && (
                    <span className="text-[10px] font-game text-white/65 block truncate">
                      Manager: {winningFranchise.managerName}
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-[10px] font-game font-bold text-white/60 uppercase block">
                  FINAL PRICE
                </span>
                <span className="font-numbers font-black text-xl sm:text-2xl text-[#B8F34A]">
                  {formatCrores(soldPrice)}
                </span>
              </div>
            </div>

            {/* Updated Remaining Purse + Player Highlights */}
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left animate-lot-enter"
              style={{ animationDelay: '200ms' }}
            >
              <div
                data-testid="sold-spotlight-purse"
                className="rounded-xl bg-[#0B1E38] border border-white/15 px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Wallet className="w-4 h-4 text-[#35C5E8] shrink-0" />
                  <span className="text-[10px] font-game font-bold uppercase text-white/65 truncate">
                    {winningFranchise.shortName} Purse Left
                  </span>
                </div>
                <span className="font-numbers font-black text-sm text-[#FFC94A] shrink-0">
                  {formatCrores(winningFranchise.purse)}
                </span>
              </div>

              <div
                data-testid="sold-spotlight-highlights"
                className="rounded-xl bg-[#0B1E38] border border-white/15 px-3 py-2 flex flex-col justify-center min-w-0"
              >
                <span className="text-[9px] font-game font-bold uppercase text-[#35C5E8] tracking-wider">
                  PLAYER SPOTLIGHT
                </span>
                <span className="font-game text-xs text-white/90 truncate">
                  {highlights.slice(0, 2).join(' • ') ||
                    `${player.playerTier} • ${player.role}`}
                </span>
              </div>
            </div>

            {/* Exact 5-Second Spotlight Progress */}
            <div
              data-testid="sold-spotlight-countdown"
              className="w-full rounded-xl bg-[#071B35] border border-[#B8F34A]/40 p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs font-game">
                <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#B8F34A]">
                  <Clock className="w-3.5 h-3.5" />
                  {secondsLeft > 0
                    ? `Spotlight • Next player in ${secondsLeft}s`
                    : 'Advancing to next player...'}
                </span>
                <span className="font-numbers font-black text-white/80">
                  {secondsLeft}s
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#B8F34A] rounded-full transition-all duration-100 ease-linear"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {canControlLot && remainingMs === 0 ? (
              <button
                type="button"
                onClick={() => {
                  playSound('button-click');
                  onNextPlayer();
                }}
                className="arcade-btn arcade-btn-green w-full py-2.5 px-4 text-sm font-black tracking-wider"
              >
                ADVANCING TO NEXT PLAYER...
              </button>
            ) : !canControlLot && onDismiss ? (
              <button
                type="button"
                onClick={onDismiss}
                className="text-xs font-game text-[#35C5E8] hover:underline cursor-pointer"
              >
                Hide overlay to view scoreboard
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
