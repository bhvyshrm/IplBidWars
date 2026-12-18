'use client';

import React, { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Crown,
  Layers,
  Loader2,
  Play,
  Shield,
  Users,
  Wallet,
} from 'lucide-react';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { DIFFICULTY_MODE_DETAILS } from '@/lib/ai/franchise-personalities';
import type { PoolBriefingData } from '@/lib/pool-briefing';
import type { ConfiguredAuctionRules } from '@/lib/pre-auction-onboarding';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { formatCrores } from '@/lib/utils';

interface ReadyCheckStepProps {
  managerName: string;
  userFranchise?: AuctionFranchiseState;
  franchises: AuctionFranchiseState[];
  isSinglePlayer: boolean;
  isDemo: boolean;
  aiDifficulty: string | null;
  briefing: PoolBriefingData;
  rules: ConfiguredAuctionRules;
  canStartAuction: boolean;
  isStarting: boolean;
  onStartAuction: () => void;
  onReviewRules: () => void;
}

export function ReadyCheckStep({
  managerName,
  userFranchise,
  franchises,
  isSinglePlayer,
  isDemo,
  aiDifficulty,
  briefing,
  rules,
  canStartAuction,
  isStarting,
  onStartAuction,
  onReviewRules,
}: ReadyCheckStepProps) {
  const startLockRef = useRef(false);

  useEffect(() => {
    if (!isStarting) {
      startLockRef.current = false;
    }
  }, [isStarting]);

  const handleReadyStart = () => {
    if (!canStartAuction || isStarting || startLockRef.current) return;
    startLockRef.current = true;
    onStartAuction();
  };

  const rivalFranchises = franchises.filter((f) => f.id !== userFranchise?.id);
  const diffKey = (aiDifficulty ?? 'medium').toLowerCase() as
    | 'easy'
    | 'medium'
    | 'hard';
  const diffMeta = DIFFICULTY_MODE_DETAILS[diffKey] ?? DIFFICULTY_MODE_DETAILS.medium;

  const primaryColor = userFranchise?.primaryColor ?? '#B8F34A';

  const keyRulesChecklist = [
    `${formatCrores(rules.startingPurseCrores)} starting purse per franchise`,
    '+₹10 Lakh increments below ₹1 Cr • +₹25 Lakh at or above ₹1 Cr',
    `Squad size: ${rules.minSquadSize} target min – ${rules.maxSquadSize} max players`,
    `Max ${rules.maxOverseasPlayers} overseas players per squad`,
    `${rules.timerSeconds}s bid timer • Unsold capped players move to Set O`,
  ];

  return (
    <div
      data-testid="onboarding-ready-step"
      className="w-full max-w-4xl mx-auto space-y-3 sm:space-y-4 landscape:space-y-2.5"
    >
      {/* Main Ready Check Card */}
      <section
        className="game-card-elevated relative overflow-hidden p-4 sm:p-6 landscape:p-4 border-2 bg-[#071B35]/95 space-y-4 landscape:space-y-3"
        style={{
          borderColor: `${primaryColor}AA`,
          boxShadow: `0 18px 48px rgba(0,0,0,0.8), 0 0 32px ${primaryColor}26`,
        }}
      >
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-1.5"
          style={{
            background: `linear-gradient(90deg, ${primaryColor}, ${
              userFranchise?.secondaryColor ?? '#35C5E8'
            })`,
          }}
        />

        {/* Heading */}
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#B8F34A]/15 border border-[#B8F34A]/45 text-[10px] font-game font-black uppercase tracking-widest text-[#B8F34A]">
            <Crown className="w-3.5 h-3.5" />
            <span>STEP 6 • FINAL READY CHECK</span>
          </div>
          <h2 className="font-display text-4xl sm:text-5xl landscape:text-3xl text-white uppercase tracking-wide leading-none">
            ARE YOU READY, MANAGER?
          </h2>
          <p className="text-xs sm:text-sm landscape:text-xs text-white/75">
            Verify your franchise setup, opponents, and opening pool before the
            5-second stadium countdown begins.
          </p>
        </div>

        {/* Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 landscape:gap-2">
          {/* Selected Franchise */}
          <div className="rounded-2xl bg-[#0B1E38] border border-white/15 p-3 flex items-center gap-3">
            <FranchiseBadge
              shortName={userFranchise?.shortName ?? 'IPL'}
              primaryColor={userFranchise?.primaryColor ?? '#35C5E8'}
              secondaryColor={userFranchise?.secondaryColor ?? '#FFC94A'}
              textColor={userFranchise?.textColor}
              size="md"
              isActive={true}
            />
            <div className="min-w-0">
              <span className="text-[9px] font-game uppercase text-white/55 block">
                SELECTED FRANCHISE
              </span>
              <span className="font-game font-black text-xs sm:text-sm text-white block truncate">
                {userFranchise?.name ?? 'Spectator'}
              </span>
              <span className="text-[10px] font-game text-[#35C5E8] block truncate">
                Manager: {managerName}
              </span>
            </div>
          </div>

          {/* Starting Purse */}
          <div className="rounded-2xl bg-[#0B1E38] border border-white/15 p-3 flex items-center justify-between gap-2">
            <div>
              <span className="text-[9px] font-game uppercase text-white/55 flex items-center gap-1">
                <Wallet className="w-3 h-3 text-[#B8F34A]" />
                REMAINING STARTING PURSE
              </span>
              <span className="font-numbers font-black text-2xl text-[#B8F34A] block leading-tight mt-0.5">
                {formatCrores(
                  userFranchise?.purse ?? rules.startingPurseCrores
                )}
              </span>
            </div>
            <span className="text-[10px] font-numbers font-bold text-white/60 text-right">
              0/{rules.maxSquadSize} Slots
            </span>
          </div>

          {/* Difficulty */}
          <div className="rounded-2xl bg-[#0B1E38] border border-white/15 p-3 flex items-center justify-between gap-2">
            <div>
              <span className="text-[9px] font-game uppercase text-white/55 flex items-center gap-1">
                <Shield className="w-3 h-3 text-[#FFC94A]" />
                AUCTION DIFFICULTY
              </span>
              <span
                className="font-game font-black text-lg uppercase block mt-0.5"
                style={{ color: isSinglePlayer ? diffMeta.accent : '#FFC94A' }}
              >
                {isSinglePlayer
                  ? diffMeta.label
                  : isDemo
                  ? 'Practice Mode'
                  : 'Live Multiplayer'}
              </span>
            </div>
            <span className="text-[10px] font-game text-white/60 text-right">
              {rules.timerSeconds}s Timer
            </span>
          </div>

          {/* Computer Opponents / Rivals */}
          <div className="rounded-2xl bg-[#0B1E38] border border-white/15 p-3 space-y-1.5 sm:col-span-2 lg:col-span-1">
            <span className="text-[9px] font-game uppercase text-white/55 flex items-center gap-1">
              {isSinglePlayer ? (
                <Bot className="w-3 h-3 text-[#FF8138]" />
              ) : (
                <Users className="w-3 h-3 text-[#FF8138]" />
              )}
              {isSinglePlayer
                ? `COMPUTER OPPONENTS (${rivalFranchises.length})`
                : `RIVAL FRANCHISES (${rivalFranchises.length})`}
            </span>
            <div className="flex flex-wrap gap-1">
              {rivalFranchises.map((f) => (
                <span
                  key={f.id}
                  className="px-1.5 py-0.5 rounded text-[9px] font-game font-black border"
                  style={{
                    backgroundColor: f.primaryColor,
                    borderColor: f.secondaryColor,
                    color: f.textColor,
                  }}
                >
                  {f.shortName}
                </span>
              ))}
            </div>
          </div>

          {/* Upcoming Player Pool */}
          <div className="rounded-2xl bg-[#0B1E38] border border-[#35C5E8]/35 p-3 sm:col-span-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[9px] font-game uppercase text-[#35C5E8] flex items-center gap-1 font-black">
                <Layers className="w-3 h-3" />
                UPCOMING PLAYER POOL ({briefing.badgeLabel})
              </span>
              <span className="font-game font-black text-sm sm:text-base text-white block truncate mt-0.5">
                {briefing.title}
              </span>
              <span className="text-[10px] font-game text-white/65 block truncate">
                {briefing.stats.batters} Bat • {briefing.stats.bowlers} Bowl •{' '}
                {briefing.stats.allRounders} AR • {briefing.stats.wicketkeepers}{' '}
                WK
              </span>
            </div>
            <div className="text-right shrink-0">
              <span className="font-numbers font-black text-2xl text-[#FFC94A] block leading-none">
                {briefing.stats.totalPlayers}
              </span>
              <span className="text-[9px] font-game uppercase text-white/55">
                Players
              </span>
            </div>
          </div>
        </div>

        {/* Important Auction Rules Summary */}
        <div className="rounded-2xl bg-[#0B1E38]/90 border border-white/12 p-3 sm:p-3.5 space-y-2">
          <span className="text-[10px] font-game font-black uppercase tracking-wider text-[#FFC94A] block">
            IMPORTANT AUCTION RULES
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-game text-white/80">
            {keyRulesChecklist.map((item) => (
              <div key={item} className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#B8F34A] shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Two Clear Actions (Never auto-starts) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
          <button
            type="button"
            disabled={isStarting}
            onClick={onReviewRules}
            data-testid="ready-review-rules-btn"
            className="arcade-btn arcade-btn-dark min-h-[50px] px-5 text-xs sm:text-sm font-black tracking-wide flex items-center justify-center gap-2 order-2 sm:order-1 disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4 text-[#35C5E8]" />
            <span>GO BACK — REVIEW RULES</span>
          </button>

          {canStartAuction ? (
            <button
              type="button"
              disabled={isStarting}
              onClick={handleReadyStart}
              data-testid="ready-start-auction-btn"
              className={`arcade-btn min-h-[54px] px-7 sm:px-9 text-sm sm:text-base font-black tracking-wider flex items-center justify-center gap-2.5 order-1 sm:order-2 ${
                isStarting
                  ? 'bg-white/15 text-white/60 border-white/20 cursor-not-allowed shadow-none'
                  : 'arcade-btn-green shadow-[0_6px_0_#5E9911,0_14px_30px_rgba(184,243,74,0.4)]'
              }`}
            >
              {isStarting ? (
                <Loader2 className="w-5 h-5 animate-spin text-white" />
              ) : (
                <Play className="w-5 h-5 text-[#071B35] fill-[#071B35]" />
              )}
              <span>
                {isStarting
                  ? 'PREPARING STADIUM...'
                  : "I'M READY — START AUCTION"}
              </span>
            </button>
          ) : (
            <div
              data-testid="waiting-host-start-banner"
              className="min-h-[50px] px-5 rounded-2xl bg-[#0D213D] border border-[#35C5E8]/45 text-xs font-game font-bold text-[#35C5E8] flex items-center justify-center order-1 sm:order-2"
            >
              Waiting for Host to Start Auction...
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
