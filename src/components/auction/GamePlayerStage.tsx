'use client';

import React, { useState, useEffect } from 'react';
import { Player, Franchise } from '@/lib/types';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { formatCrores } from '@/lib/utils';
import { Clock, Trophy } from 'lucide-react';

interface GamePlayerStageProps {
  player: Player;
  currentBid: number;
  leadingFranchise?: Franchise;
  userFranchise?: Franchise;
  timerSeconds: number;
  hammerStage: number; // 0 = none, 1 = going once, 2 = going twice, 3 = sold
}

export function GamePlayerStage({
  player,
  currentBid,
  leadingFranchise,
  timerSeconds,
  hammerStage,
}: GamePlayerStageProps) {
  const [flashKey, setFlashKey] = useState(0);

  // Trigger flash animation on bid change
  useEffect(() => {
    setFlashKey((prev) => prev + 1);
  }, [currentBid]);

  const timerColor =
    timerSeconds <= 3
      ? 'bg-[#FF5D68] text-[#FF5D68] border-[#FF5D68]'
      : timerSeconds <= 6
      ? 'bg-[#FF8138] text-[#FF8138] border-[#FF8138]'
      : 'bg-[#B8F34A] text-[#B8F34A] border-[#B8F34A]';

  return (
    <div className="relative w-full flex flex-col items-center justify-center select-none overflow-hidden rounded-3xl border-2 border-[#35C5E8]/30 bg-gradient-to-b from-[#0B1E38]/90 via-[#07172C]/95 to-[#051020] shadow-[0_15px_50px_rgba(0,0,0,0.8)] p-3 sm:p-5">
      {/* 1. Stage Lighting & Backstage Ambience */}
      <div className="absolute top-0 inset-x-0 h-40 bg-radial-gradient from-[#35C5E8]/20 via-transparent to-transparent pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-[#B8F34A]/10 blur-[90px] rounded-full pointer-events-none" />

      {/* 2. Background Auction Table & Team Bidders (Inspired by Reference Screenshot) */}
      <div className="relative w-full max-w-2xl h-24 sm:h-28 flex items-end justify-center mb-1 overflow-hidden opacity-90">
        {/* Table Backdrop with LED wall pattern */}
        <div className="absolute inset-x-4 top-2 h-16 rounded-t-2xl bg-[#091526]/80 border-t border-x border-white/10 flex items-center justify-around px-4">
          <div className="w-8 h-8 rounded-full bg-[#35C5E8]/10 border border-[#35C5E8]/30 flex items-center justify-center">
            <span className="text-[10px] font-game font-black text-[#35C5E8]">STAGE</span>
          </div>
          {/* LED Ring Pattern from reference photo */}
          <div className="flex items-center gap-1.5 opacity-30">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="w-2 h-2 rounded-full bg-[#B8F34A]" />
            ))}
          </div>
          <div className="w-8 h-8 rounded-full bg-[#FF8138]/10 border border-[#FF8138]/30 flex items-center justify-center">
            <Trophy className="w-4 h-4 text-[#FFC94A]" />
          </div>
        </div>

        {/* Team Table Desk with Representatives */}
        <div className="relative z-10 w-full flex items-end justify-center gap-4 sm:gap-8 px-4 pb-2 border-b-4 border-white/20">
          {/* Team Manager 1 */}
          <div className="flex flex-col items-center opacity-75 hidden sm:flex">
            <div className="w-7 h-7 rounded-full bg-[#E0AC69] border border-[#071B35] relative">
              <div className="w-full h-3 bg-[#2563EB] rounded-t-full" />
            </div>
            <div className="w-12 h-6 bg-[#2563EB] rounded-t-lg border-t border-white/30" />
          </div>

          {/* Active Bidding Desk with Winning Franchise Paddle (like orange team table in photo!) */}
          <div className="flex flex-col items-center">
            {/* Franchise Paddle Raised */}
            <div className="flex flex-col items-center -mb-1 animate-bounce">
              <div
                className="px-2.5 py-1 rounded-lg text-white font-game font-black text-[10px] tracking-wider border-2 shadow-[0_0_15px_rgba(255,129,56,0.6)] flex items-center gap-1.5"
                style={{
                  backgroundColor: leadingFranchise?.primaryColor || '#FF8138',
                  borderColor: '#FFFFFF',
                }}
              >
                <span>{leadingFranchise?.shortName || 'BIDDER'}</span>
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
              </div>
              <div className="w-1 h-5 bg-[#D4A373] border-x border-[#071B35]" />
            </div>

            {/* Team Manager Avatars at Table */}
            <div className="flex items-end gap-2">
              <div className="w-8 h-8 rounded-full bg-[#E0AC69] border-2 border-[#071B35] relative overflow-hidden">
                <div
                  className="absolute inset-x-0 bottom-0 h-4"
                  style={{ backgroundColor: leadingFranchise?.primaryColor || '#FF8138' }}
                />
              </div>
              <div className="w-9 h-9 rounded-full bg-[#F5CBA7] border-2 border-[#071B35] relative overflow-hidden">
                <div
                  className="absolute inset-x-0 bottom-0 h-5"
                  style={{ backgroundColor: leadingFranchise?.primaryColor || '#FF8138' }}
                />
              </div>
            </div>

            {/* Auction Table Surface */}
            <div
              className="w-36 sm:w-48 h-5 rounded-t-md border-t-2 border-white/40 flex items-center justify-center gap-2 px-2 shadow-inner"
              style={{ backgroundColor: leadingFranchise?.primaryColor || '#FF8138' }}
            >
              {/* Laptop icon & Water glass */}
              <div className="w-6 h-3 bg-white/80 rounded-t-sm" />
              <div className="w-2 h-3.5 bg-[#35C5E8]/50 rounded-sm" />
            </div>
          </div>

          {/* Team Manager 3 */}
          <div className="flex flex-col items-center opacity-75 hidden sm:flex">
            <div className="w-7 h-7 rounded-full bg-[#C68642] border border-[#071B35] relative">
              <div className="w-full h-3 bg-[#DC2626] rounded-t-full" />
            </div>
            <div className="w-12 h-6 bg-[#DC2626] rounded-t-lg border-t border-white/30" />
          </div>
        </div>
      </div>

      {/* 3. Timer & Hammer Stage Indicator */}
      <div className="relative z-10 w-full max-w-xl flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#071B35]/90 border border-white/15 mb-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#35C5E8]" />
          <span className="font-game text-xs font-bold text-white/80 uppercase">
            GAVEL COUNTDOWN
          </span>
        </div>

        {/* Warning Stage Badge */}
        <div className="flex items-center gap-2">
          {hammerStage === 1 && (
            <span className="font-game font-black text-xs px-2.5 py-0.5 rounded-full bg-[#FF8138] text-white animate-pulse">
              GOING ONCE! 🔨
            </span>
          )}
          {hammerStage === 2 && (
            <span className="font-game font-black text-xs px-2.5 py-0.5 rounded-full bg-[#FF5D68] text-white animate-bounce">
              GOING TWICE!! 🔨🔨
            </span>
          )}
          {hammerStage === 3 && (
            <span className="font-game font-black text-xs px-2.5 py-0.5 rounded-full bg-[#B8F34A] text-[#071B35]">
              HAMMER DOWN! 🎯
            </span>
          )}

          {/* Large Countdown Number */}
          <div
            className={`font-numbers font-black text-sm sm:text-base px-3 py-0.5 rounded-lg border-2 flex items-center gap-1 ${timerColor}`}
          >
            <span>{timerSeconds}s</span>
          </div>
        </div>
      </div>

      {/* 4. BROADCAST PLAYER PRESENTATION OVERLAY (Directly inspired by Reference Screenshot) */}
      <div
        key={player.id}
        className="relative z-10 w-full max-w-2xl animate-player-enter flex flex-col items-center"
      >
        {/* Arched Crested Frame with Cartoon Player Portrait */}
        <div className="relative -mb-6 z-20 flex flex-col items-center">
          {/* Glowing Arched Badge Background */}
          <div
            className="w-32 h-36 sm:w-40 sm:h-44 rounded-t-full rounded-b-2xl p-1.5 border-4 border-[#35C5E8] shadow-[0_0_25px_rgba(53,197,232,0.5)] flex items-center justify-center relative overflow-hidden"
            style={{
              background: `linear-gradient(180deg, ${player.accentColor || '#35C5E8'}40 0%, #071B35 100%)`,
            }}
          >
            {/* Player Cartoon Illustration */}
            <CartoonPlayerArt
              name={player.name}
              role={player.role}
              accentColor={player.accentColor}
              size="lg"
              isOverseas={player.isOverseas}
            />

            {/* Role Badge Overlay on Portrait */}
            <div className="absolute bottom-1.5 inset-x-2 flex justify-center">
              <span className="font-game font-black text-[9px] uppercase tracking-wider px-2 py-0.5 rounded bg-[#071B35]/90 border border-white/20 text-[#B8F34A] shadow">
                {player.role.toUpperCase()}
              </span>
            </div>
          </div>
        </div>

        {/* Lower-Third Broadcast Scoreboard (3-Box Stadium Layout) */}
        <div className="w-full grid grid-cols-12 gap-1.5 sm:gap-2.5 pt-7 pb-2 px-2 sm:px-4 rounded-2xl bg-gradient-to-r from-[#071B35] via-[#0E274A] to-[#071B35] border-2 border-[#35C5E8]/60 shadow-[0_10px_35px_rgba(0,0,0,0.8)]">
          {/* Left Wing Box: BASE PRICE */}
          <div className="col-span-4 bg-[#051426] border-2 border-white/15 rounded-xl p-2 sm:p-2.5 text-center flex flex-col justify-center">
            <span className="font-game font-bold text-[9px] sm:text-[10px] text-white/60 uppercase tracking-wider block">
              BASE PRICE
            </span>
            <span className="font-numbers font-black text-base sm:text-2xl text-white drop-shadow">
              {formatCrores(player.basePrice)}
            </span>
            <span className="text-[9px] font-game text-[#35C5E8] mt-0.5 hidden xs:block">
              {player.marqueeTier}
            </span>
          </div>

          {/* Center Box: PLAYER NAME & BIO */}
          <div className="col-span-4 bg-[#071A33] border-2 border-[#B8F34A]/50 rounded-xl p-2 sm:p-2.5 text-center flex flex-col justify-center">
            <h2 className="font-display text-2xl sm:text-3xl md:text-4xl text-white font-bold tracking-wide uppercase leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
              {player.name}
            </h2>
            <div className="flex items-center justify-center gap-1.5 mt-0.5 flex-wrap">
              <span className="font-game font-black text-[9px] sm:text-[10px] text-[#B8F34A] uppercase">
                {player.role}
              </span>
              <span className="text-white/40 text-[9px]">•</span>
              <span className="font-game text-[9px] sm:text-[10px] text-white/80">
                AGE {player.age}
              </span>
              <span className="text-white/40 text-[9px]">•</span>
              <span className="font-game font-bold text-[9px] sm:text-[10px] text-[#35C5E8]">
                {player.nationality.slice(0, 3).toUpperCase()}
              </span>
            </div>
          </div>

          {/* Right Wing Box: CURRENT BID (Flashing & Highlighted) */}
          <div className="col-span-4 bg-gradient-to-b from-[#0A304E] to-[#051426] border-2 border-[#B8F34A] rounded-xl p-2 sm:p-2.5 text-center flex flex-col justify-center shadow-[0_0_15px_rgba(184,243,74,0.3)]">
            <span className="font-game font-black text-[9px] sm:text-[10px] text-[#B8F34A] uppercase tracking-wider block">
              CURRENT BID
            </span>
            <span
              key={flashKey}
              className="font-numbers font-black text-base sm:text-2xl md:text-3xl text-[#B8F34A] drop-shadow-[0_0_10px_rgba(184,243,74,0.7)] animate-bid-flash"
            >
              {formatCrores(currentBid)}
            </span>
            <div className="flex items-center justify-center gap-1 mt-0.5 truncate">
              <span className="text-[9px] font-game text-white/60">BY:</span>
              <span
                className="font-game font-black text-[9px] sm:text-[10px] truncate max-w-[90px]"
                style={{ color: leadingFranchise?.accentColor || '#FFFFFF' }}
              >
                {leadingFranchise?.shortName || 'NO BIDS'}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Metadata Banner Strip (IPL Style info bar as in reference image) */}
        <div className="w-full mt-1.5 py-1 px-3 rounded-lg bg-[#050E1B] border border-white/10 flex items-center justify-between text-[10px] sm:text-xs text-white/70 font-game">
          <div className="flex items-center gap-2 truncate">
            <span className="font-bold text-white uppercase">{player.subRole}</span>
            <span className="text-white/40 hidden sm:inline">|</span>
            <span className="hidden sm:inline text-white/60">BAT: {player.battingStyle}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {player.stats.strikeRate && (
              <span className="text-[#FFC94A] font-bold">
                SR: {player.stats.strikeRate}
              </span>
            )}
            {player.stats.wickets ? (
              <span className="text-[#35C5E8] font-bold">
                WKTS: {player.stats.wickets}
              </span>
            ) : null}
            <span className="text-white/40 uppercase font-mono text-[9px]">
              LOT #{player.id}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
