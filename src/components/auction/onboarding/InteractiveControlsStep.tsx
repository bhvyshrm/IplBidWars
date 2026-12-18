'use client';

import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FastForward,
  Gavel,
  Globe,
  Hand,
  Info,
  SkipForward,
  Users,
  Wallet,
} from 'lucide-react';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import {
  INTERACTIVE_CONTROL_HOTSPOTS,
  type ConfiguredAuctionRules,
  type TutorialControlId,
} from '@/lib/pre-auction-onboarding';
import type { Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface InteractiveControlsStepProps {
  samplePlayer?: Player | null;
  userFranchise?: AuctionFranchiseState;
  rivalFranchise?: AuctionFranchiseState;
  rules: ConfiguredAuctionRules;
  onSkipTutorial: () => void;
}

export function InteractiveControlsStep({
  samplePlayer,
  userFranchise,
  rivalFranchise,
  rules,
  onSkipTutorial,
}: InteractiveControlsStepProps) {
  const { playSound } = useAudio();
  const [selectedId, setSelectedId] = useState<TutorialControlId>('bid');

  const activeIdx = Math.max(
    0,
    INTERACTIVE_CONTROL_HOTSPOTS.findIndex((c) => c.id === selectedId)
  );
  const activeControl = INTERACTIVE_CONTROL_HOTSPOTS[activeIdx];

  const handleSelect = (id: TutorialControlId) => {
    playSound('selection');
    setSelectedId(id);
  };

  const handleStep = (delta: number) => {
    const nextIdx =
      (activeIdx + delta + INTERACTIVE_CONTROL_HOTSPOTS.length) %
      INTERACTIVE_CONTROL_HOTSPOTS.length;
    handleSelect(INTERACTIVE_CONTROL_HOTSPOTS[nextIdx].id);
  };

  const isSelected = (id: TutorialControlId) => selectedId === id;

  const hotspotRing = (id: TutorialControlId, color = '#B8F34A') =>
    isSelected(id)
      ? {
          boxShadow: `0 0 0 3px ${color}, 0 0 22px ${color}66`,
        }
      : undefined;

  const displayPlayerName = samplePlayer?.name ?? 'Star Marquee Player';
  const displayPlayerRole = samplePlayer?.role ?? 'All-Rounder';
  const displayPlayerNat = samplePlayer?.nationality ?? 'India';
  const displayPlayerBase = samplePlayer?.basePrice ?? 2;
  const displayPlayerRating = samplePlayer?.playerRating ?? 88;
  const leadingTeam = rivalFranchise ?? userFranchise;

  return (
    <div
      data-testid="onboarding-controls-step"
      className="w-full max-w-5xl mx-auto space-y-3 sm:space-y-4 landscape:space-y-2"
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-game font-black uppercase tracking-widest text-[#35C5E8]">
            <Hand className="w-3.5 h-3.5" />
            <span>STEP 3 • INTERACTIVE ARENA TOUR</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl landscape:text-2xl text-white uppercase tracking-wide leading-none mt-0.5">
            TAP ANY CONTROL TO LEARN
          </h2>
        </div>

        <button
          type="button"
          onClick={onSkipTutorial}
          data-testid="controls-skip-tutorial-btn"
          className="px-3 py-1.5 rounded-xl bg-[#0D213D] border border-white/20 hover:border-[#35C5E8] text-[11px] font-game font-bold text-[#35C5E8] flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>SKIP TUTORIAL</span>
        </button>
      </div>

      {/* Control Selector Pills (Easy Thumb Access on Mobile) */}
      <div
        role="tablist"
        aria-label="Auction Controls"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
      >
        {INTERACTIVE_CONTROL_HOTSPOTS.map((ctrl, idx) => {
          const active = ctrl.id === selectedId;
          return (
            <button
              key={ctrl.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`control-pill-${ctrl.id}`}
              onClick={() => handleSelect(ctrl.id)}
              className={`px-2.5 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-game font-black uppercase whitespace-nowrap border shrink-0 transition-all cursor-pointer ${
                active
                  ? 'bg-[#B8F34A] text-[#071B35] border-[#D6FFA3] shadow'
                  : 'bg-[#0B1E38]/90 text-white/75 border-white/15 hover:border-[#35C5E8]/50'
              }`}
            >
              {idx + 1}. {ctrl.label}
            </button>
          );
        })}
      </div>

      {/* Main Split: Interactive Real-UI Arena Preview + Explanation Spotlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 landscape:grid-cols-12 gap-3 landscape:gap-2.5 items-stretch">
        {/* LEFT (7 cols): Interactive Live-UI Preview */}
        <div className="lg:col-span-7 landscape:col-span-7 rounded-2xl border-2 border-[#35C5E8]/40 bg-[#051021]/95 p-2.5 sm:p-3.5 space-y-2.5 shadow-xl">
          {/* 1. PURSE (Scoreboard Strip replica) */}
          <button
            type="button"
            onClick={() => handleSelect('purse')}
            data-testid="hotspot-purse"
            className={`w-full text-left rounded-xl p-2 bg-[#071B35] border-2 transition-all cursor-pointer ${
              isSelected('purse') ? 'border-[#B8F34A]' : 'border-white/12 hover:border-white/30'
            }`}
            style={hotspotRing('purse', '#B8F34A')}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FranchiseBadge
                  shortName={userFranchise?.shortName ?? 'YOU'}
                  primaryColor={userFranchise?.primaryColor ?? '#35C5E8'}
                  secondaryColor={userFranchise?.secondaryColor ?? '#FFC94A'}
                  textColor={userFranchise?.textColor}
                  size="xs"
                />
                <span className="text-[10px] font-game font-black text-white uppercase truncate">
                  {userFranchise?.shortName ?? 'YOUR TEAM'} SCOREBOARD
                </span>
                <span className="px-1.5 py-0.2 rounded bg-[#35C5E8] text-[#071B35] text-[8px] font-game font-black">
                  YOU
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Wallet className="w-3.5 h-3.5 text-[#B8F34A]" />
                <span className="font-numbers font-black text-xs sm:text-sm text-[#B8F34A]">
                  {formatCrores(rules.startingPurseCrores)}
                </span>
                <span className="text-[9px] font-numbers text-white/55">
                  • 0/{rules.maxSquadSize}
                </span>
              </div>
            </div>
          </button>

          {/* 2. PLAYER CARD (GamePlayerStage / MobileAuctionArena replica) */}
          <button
            type="button"
            onClick={() => handleSelect('player-card')}
            data-testid="hotspot-player-card"
            className={`w-full text-left rounded-xl p-2.5 bg-gradient-to-b from-[#0E2442] to-[#07162A] border-2 transition-all cursor-pointer ${
              isSelected('player-card')
                ? 'border-[#35C5E8]'
                : 'border-white/15 hover:border-white/35'
            }`}
            style={hotspotRing('player-card', '#35C5E8')}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-[#071B35] border border-white/15 font-numbers font-black text-[9px] text-[#35C5E8]">
                  LOT #1
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#B8F34A]/20 text-[#B8F34A] font-game font-black text-[9px]">
                  ON THE BLOCK
                </span>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#071B35] border border-white/20 text-[9px] font-game font-bold text-[#FFC94A]">
                <Info className="w-2.5 h-2.5" />
                DETAILS
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-14 h-16 rounded-xl bg-[#071B35] border border-[#35C5E8]/45 flex items-center justify-center shrink-0 overflow-hidden">
                {samplePlayer ? (
                  <CartoonPlayerArt
                    name={samplePlayer.name}
                    role={samplePlayer.role}
                    playerCode={samplePlayer.playerCode}
                    playerTier={samplePlayer.playerTier}
                    cappedStatus={samplePlayer.cappedStatus}
                    avatarConfig={samplePlayer.avatarConfig}
                    profileImageUrl={samplePlayer.profileImageUrl}
                    accentColor={samplePlayer.accentColor}
                    size="sm"
                    isOverseas={samplePlayer.isOverseas}
                  />
                ) : (
                  <span className="font-display text-xl text-[#35C5E8]">PL</span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-game font-black uppercase text-[#35C5E8]">
                    {displayPlayerNat}
                  </span>
                  {samplePlayer?.isOverseas && (
                    <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-[#FFC94A]/15 text-[#FFC94A] text-[8px] font-black">
                      <Globe className="w-2.5 h-2.5" /> OS
                    </span>
                  )}
                  <span className="px-1.5 py-0.2 rounded bg-white/10 text-[8px] font-numbers font-bold text-white/80">
                    OVR {displayPlayerRating}
                  </span>
                </div>
                <p className="font-display text-xl sm:text-2xl text-white uppercase leading-none truncate mt-0.5">
                  {displayPlayerName}
                </p>
                <div className="flex items-center gap-2 mt-1 text-[10px] font-game text-white/75">
                  <span className="px-1.5 py-0.5 rounded bg-[#071B35] text-[#B8F34A] font-black">
                    {displayPlayerRole}
                  </span>
                  <span className="font-numbers font-bold text-[#FFC94A]">
                    Base {formatCrores(displayPlayerBase)}
                  </span>
                </div>
              </div>
            </div>
          </button>

          {/* 3. CURRENT BID + HIGHEST BIDDER + AUCTION TIMER */}
          <div className="grid grid-cols-3 gap-2">
            {/* CURRENT BID */}
            <button
              type="button"
              onClick={() => handleSelect('current-bid')}
              data-testid="hotspot-current-bid"
              className={`text-left rounded-xl p-2 bg-[#071B35] border-2 transition-all cursor-pointer ${
                isSelected('current-bid')
                  ? 'border-[#B8F34A]'
                  : 'border-white/15 hover:border-white/35'
              }`}
              style={hotspotRing('current-bid', '#B8F34A')}
            >
              <span className="block text-[8px] sm:text-[9px] font-game font-black uppercase text-white/55">
                CURRENT BID
              </span>
              <span className="font-numbers font-black text-base sm:text-lg text-[#B8F34A] block leading-tight mt-0.5">
                ₹2.25 Cr
              </span>
              <span className="text-[9px] font-numbers text-[#35C5E8] block truncate">
                Next ₹2.50 Cr
              </span>
            </button>

            {/* HIGHEST BIDDER */}
            <button
              type="button"
              onClick={() => handleSelect('highest-bidder')}
              data-testid="hotspot-highest-bidder"
              className={`text-left rounded-xl p-2 bg-[#071B35] border-2 transition-all cursor-pointer ${
                isSelected('highest-bidder')
                  ? 'border-[#FFC94A]'
                  : 'border-white/15 hover:border-white/35'
              }`}
              style={hotspotRing('highest-bidder', '#FFC94A')}
            >
              <span className="block text-[8px] sm:text-[9px] font-game font-black uppercase text-white/55 truncate">
                HIGHEST BIDDER
              </span>
              <div className="flex items-center gap-1.5 mt-1">
                <FranchiseBadge
                  shortName={leadingTeam?.shortName ?? 'MI'}
                  primaryColor={leadingTeam?.primaryColor ?? '#004B8D'}
                  secondaryColor={leadingTeam?.secondaryColor ?? '#FFD141'}
                  textColor={leadingTeam?.textColor}
                  size="xs"
                />
                <div className="min-w-0">
                  <span className="font-game font-black text-[11px] text-white block truncate leading-none">
                    {leadingTeam?.shortName ?? 'MI'}
                  </span>
                  <span className="text-[8px] font-game font-bold text-[#FFC94A] uppercase">
                    LEADING
                  </span>
                </div>
              </div>
            </button>

            {/* AUCTION TIMER */}
            <button
              type="button"
              onClick={() => handleSelect('auction-timer')}
              data-testid="hotspot-auction-timer"
              className={`text-left rounded-xl p-2 bg-[#071B35] border-2 transition-all cursor-pointer ${
                isSelected('auction-timer')
                  ? 'border-[#FF8138]'
                  : 'border-white/15 hover:border-white/35'
              }`}
              style={hotspotRing('auction-timer', '#FF8138')}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[8px] sm:text-[9px] font-game font-black uppercase text-white/60 flex items-center gap-0.5">
                  <Clock className="w-2.5 h-2.5 text-[#35C5E8]" />
                  TIMER
                </span>
                <span className="font-numbers font-black text-sm text-[#FF8138]">
                  {rules.timerSeconds}s
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#101C32] overflow-hidden mt-1.5">
                <div className="h-full w-3/4 rounded-full bg-[#FF8138]" />
              </div>
              <span className="block text-[8px] font-game font-bold text-white/55 mt-1 truncate">
                Resets on bid
              </span>
            </button>
          </div>

          {/* 4. BID + PASS + SQUAD Controls */}
          <div className="grid grid-cols-12 gap-2 items-stretch">
            <button
              type="button"
              onClick={() => handleSelect('bid')}
              data-testid="hotspot-bid"
              className="col-span-5 arcade-btn arcade-btn-green py-2.5 px-2 text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              style={hotspotRing('bid', '#FFFFFF')}
            >
              <Gavel className="w-4 h-4 shrink-0" />
              <span className="truncate">BID ₹2.50 Cr</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelect('pass')}
              data-testid="hotspot-pass"
              className="col-span-4 arcade-btn arcade-btn-dark py-2.5 px-2 text-xs flex items-center justify-center gap-1 cursor-pointer"
              style={hotspotRing('pass', '#FF5D68')}
            >
              <SkipForward className="w-3.5 h-3.5 shrink-0" />
              <span>PASS</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelect('squad')}
              data-testid="hotspot-squad"
              className="col-span-3 rounded-xl bg-[#0B1E38] border-2 border-[#35C5E8]/45 px-2 py-2 flex flex-col items-center justify-center text-center cursor-pointer transition-all"
              style={hotspotRing('squad', '#35C5E8')}
            >
              <Users className="w-3.5 h-3.5 text-[#35C5E8]" />
              <span className="font-game font-black text-[9px] text-white uppercase mt-0.5 leading-none">
                SQUAD
              </span>
              <span className="font-numbers text-[8px] text-[#B8F34A]">
                0/{rules.maxSquadSize}
              </span>
            </button>
          </div>
        </div>

        {/* RIGHT (5 cols): Active Control Explanation Spotlight */}
        <div
          data-testid="control-explanation-card"
          className="lg:col-span-5 landscape:col-span-5 game-card-elevated p-4 sm:p-5 landscape:p-3.5 border-2 bg-[#071B35]/95 flex flex-col justify-between gap-3"
          style={{
            borderColor: `${activeControl.accentColor}99`,
            boxShadow: `0 12px 34px rgba(0,0,0,0.65), 0 0 24px ${activeControl.accentColor}22`,
          }}
        >
          <div className="space-y-2.5 landscape:space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span
                className="px-2.5 py-0.5 rounded-lg text-[10px] font-game font-black uppercase border"
                style={{
                  backgroundColor: `${activeControl.accentColor}22`,
                  borderColor: `${activeControl.accentColor}66`,
                  color: activeControl.accentColor,
                }}
              >
                CONTROL {activeIdx + 1} OF {INTERACTIVE_CONTROL_HOTSPOTS.length}
              </span>
              <span className="text-[10px] font-game text-white/55">
                {activeControl.uiControlName}
              </span>
            </div>

            <h3
              className="font-display text-3xl sm:text-4xl landscape:text-2xl uppercase tracking-wide leading-none"
              style={{ color: activeControl.accentColor }}
            >
              {activeControl.label}
            </h3>

            <p className="font-game font-bold text-xs sm:text-sm text-white leading-snug">
              {activeControl.summary}
            </p>

            <p className="text-xs sm:text-sm landscape:text-xs text-white/75 leading-relaxed">
              {activeControl.detail}
            </p>
          </div>

          <div className="pt-2 border-t border-white/12 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleStep(-1)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0B1E38] border border-white/15 hover:border-[#35C5E8] text-xs font-game font-bold text-white flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Prev Control</span>
            </button>

            <span className="font-numbers text-xs font-bold text-white/60">
              {activeIdx + 1} / {INTERACTIVE_CONTROL_HOTSPOTS.length}
            </span>

            <button
              type="button"
              onClick={() => handleStep(1)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0B1E38] border border-[#B8F34A]/45 hover:border-[#B8F34A] text-xs font-game font-bold text-[#B8F34A] flex items-center gap-1 cursor-pointer"
            >
              <span>Next Control</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
