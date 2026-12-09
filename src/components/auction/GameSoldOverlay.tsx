'use client';

import React from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import type { Player } from '@/lib/types';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pt-12 overflow-y-auto bg-[#071B35]/85 backdrop-blur-md animate-in fade-in duration-200 select-none">
      <div
        className="relative w-full max-w-lg game-card-elevated p-6 sm:p-8 text-center border-4 z-10 flex flex-col items-center"
        style={{
          borderColor: winningFranchise.primaryColor,
          boxShadow: `0 20px 80px ${winningFranchise.primaryColor}66`,
        }}
      >
        {/* Animated Rubber Stamp */}
        <div className="absolute -top-7 sm:-top-9 z-30 animate-sold-slam pointer-events-none">
          <div
            className="px-6 py-2 rounded-2xl border-4 shadow-[0_8px_25px_rgba(0,0,0,0.8)] transform -rotate-12"
            style={{
              backgroundColor: winningFranchise.primaryColor,
              borderColor: winningFranchise.secondaryColor,
            }}
          >
            <span
              className="font-display text-4xl sm:text-6xl font-black tracking-widest uppercase drop-shadow"
              style={{
                color: winningFranchise.textColor,
              }}
            >
              SOLD!
            </span>
          </div>
        </div>

        <div className="mt-4 mb-3">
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
          <div className="mb-2 px-3 py-1 rounded-full bg-[#B8F34A]/20 border border-[#B8F34A] text-[#B8F34A] font-game font-black text-xs uppercase inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            ADDED TO YOUR SQUAD!
          </div>
        )}

        <h3 className="font-display text-3xl sm:text-4xl text-white font-bold tracking-wide uppercase leading-tight mb-1">
          {player.name}
        </h3>
        <p className="font-game text-xs text-[#35C5E8] uppercase tracking-wider mb-4">
          {player.playerCode ? `${player.playerCode} • ` : ''}
          {player.role} • {player.nationality}
        </p>

        <div
          className="w-full bg-[#071B35] border-2 rounded-2xl p-4 flex items-center justify-between gap-3 mb-5"
          style={{ borderColor: winningFranchise.secondaryColor }}
        >
          <div className="flex items-center gap-3 min-w-0">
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
            <span className="font-numbers font-black text-lg sm:text-2xl text-[#B8F34A]">
              {formatCrores(soldPrice)}
            </span>
          </div>
        </div>

        {canControlLot ? (
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onNextPlayer();
            }}
            className="arcade-btn arcade-btn-green w-full py-3.5 px-6 text-base sm:text-lg flex items-center justify-center gap-2.5 tracking-wider"
          >
            <span>CONTINUE TO NEXT PLAYER</span>
            <ArrowRight className="w-5 h-5 text-[#071B35]" />
          </button>
        ) : (
          <div className="w-full space-y-2">
            <p className="font-game text-xs text-white/75 bg-[#071B35] border border-white/15 rounded-xl py-2.5 px-4">
              Waiting for host to bring up the next player...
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
