'use client';

import React from 'react';
import {
  ArrowRight,
  Bot,
  FastForward,
  MapPin,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import type { ConfiguredAuctionRules } from '@/lib/pre-auction-onboarding';
import { DIFFICULTY_MODE_DETAILS } from '@/lib/ai/franchise-personalities';
import { formatCrores } from '@/lib/utils';

interface WelcomeStepProps {
  roomCode: string;
  managerName: string;
  userFranchise?: AuctionFranchiseState;
  isSinglePlayer: boolean;
  isDemo: boolean;
  aiOpponentCount: number;
  totalFranchises: number;
  aiDifficulty: string | null;
  rules: ConfiguredAuctionRules;
  poolTitle: string;
  poolPlayerCount: number;
  isReturningUser: boolean;
  onContinue: () => void;
  onSkipTutorial: () => void;
}

export function WelcomeStep({
  roomCode,
  managerName,
  userFranchise,
  isSinglePlayer,
  isDemo,
  aiOpponentCount,
  totalFranchises,
  aiDifficulty,
  rules,
  poolTitle,
  poolPlayerCount,
  isReturningUser,
  onContinue,
  onSkipTutorial,
}: WelcomeStepProps) {
  const diffKey = (aiDifficulty ?? 'medium').toLowerCase() as
    | 'easy'
    | 'medium'
    | 'hard';
  const diffMeta = DIFFICULTY_MODE_DETAILS[diffKey] ?? DIFFICULTY_MODE_DETAILS.medium;

  const auctionModeShort = isDemo
    ? 'Practice Demo'
    : isSinglePlayer
    ? 'Solo Career'
    : 'Live Multiplayer';

  const opponentsLabel = isSinglePlayer || isDemo
    ? `${aiOpponentCount} AI Rivals`
    : `${Math.max(1, totalFranchises - 1)} Rival Managers`;

  const difficultyLabel = isSinglePlayer
    ? `${diffMeta.label}`
    : isDemo
    ? 'Practice AI'
    : 'Live PvP';

  const primaryColor = userFranchise?.primaryColor ?? '#35C5E8';
  const secondaryColor = userFranchise?.secondaryColor ?? '#B8F34A';

  return (
    <div
      data-testid="onboarding-welcome-step"
      className="w-full max-w-4xl mx-auto flex flex-col justify-center gap-3 sm:gap-4 landscape:gap-2.5"
    >
      {/* Hero Broadcast Card */}
      <div
        className="game-card-elevated relative overflow-hidden p-4 sm:p-6 landscape:p-4 border-2 bg-[#071B35]/94"
        style={{
          borderColor: `${primaryColor}99`,
          boxShadow: `0 18px 48px rgba(0,0,0,0.75), 0 0 36px ${primaryColor}28`,
        }}
      >
        {/* Top Team Accent Bar */}
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-1.5"
          style={{
            background: `linear-gradient(90deg, ${primaryColor}, ${secondaryColor})`,
          }}
        />

        <div className="flex flex-col landscape:flex-row lg:flex-row landscape:items-center lg:items-center justify-between gap-4 landscape:gap-5">
          {/* Left: Heading + Mission Copy */}
          <div className="flex-1 min-w-0 space-y-2.5 landscape:space-y-1.5 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0D2342] border border-[#FFC94A]/45 text-[10px] sm:text-xs font-game font-black uppercase tracking-widest text-[#FFC94A]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>AUCTION ROOM #{roomCode} • BRIEFING</span>
            </div>

            <h1 className="font-display text-4xl xs:text-5xl sm:text-6xl landscape:text-4xl lg:text-6xl text-white uppercase tracking-wide leading-[0.95] drop-shadow">
              WELCOME TO THE AUCTION
            </h1>

            <p className="text-xs sm:text-sm landscape:text-xs text-white/80 leading-relaxed max-w-2xl mx-auto sm:mx-0">
              Your mission is to build a championship-winning squad. Compete
              against rival franchises, discover elite players and make every
              crore count.
            </p>
          </div>

          {/* Right: Selected Franchise Crest & Manager Identity */}
          <div
            className="shrink-0 rounded-2xl p-3.5 sm:p-4 landscape:p-3 bg-[#0B1E38]/95 border-2 flex items-center gap-3.5 sm:min-w-[260px]"
            style={{ borderColor: `${primaryColor}AA` }}
          >
            <FranchiseBadge
              shortName={userFranchise?.shortName ?? 'IPL'}
              primaryColor={userFranchise?.primaryColor ?? '#35C5E8'}
              secondaryColor={userFranchise?.secondaryColor ?? '#FFC94A'}
              textColor={userFranchise?.textColor}
              size="lg"
              isActive={true}
            />
            <div className="min-w-0 text-left">
              <span className="text-[10px] font-game font-black uppercase tracking-widest text-[#B8F34A] block">
                MANAGER: {managerName}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl landscape:text-2xl text-white uppercase tracking-wide leading-none truncate mt-0.5">
                {userFranchise?.name ?? 'Your Franchise'}
              </h2>
              {userFranchise?.homeGround && (
                <p className="text-[10px] font-game text-white/65 flex items-center gap-1 mt-1 truncate">
                  <MapPin className="w-3 h-3 text-[#35C5E8] shrink-0" />
                  <span className="truncate">{userFranchise.homeGround}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Key Match Parameters Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 mt-4 landscape:mt-3">
          <div className="rounded-xl bg-[#0B1E38] border border-white/12 p-2.5 sm:p-3 landscape:p-2">
            <span className="text-[9px] sm:text-[10px] font-game uppercase text-white/55 flex items-center gap-1">
              <Wallet className="w-3 h-3 text-[#B8F34A]" />
              STARTING PURSE
            </span>
            <span className="font-numbers font-black text-lg sm:text-xl text-[#B8F34A] block mt-0.5 leading-none">
              {formatCrores(rules.startingPurseCrores)}
            </span>
          </div>

          <div className="rounded-xl bg-[#0B1E38] border border-white/12 p-2.5 sm:p-3 landscape:p-2">
            <span className="text-[9px] sm:text-[10px] font-game uppercase text-white/55 flex items-center gap-1">
              {isSinglePlayer ? (
                <Bot className="w-3 h-3 text-[#35C5E8]" />
              ) : (
                <Users className="w-3 h-3 text-[#35C5E8]" />
              )}
              OPPONENTS
            </span>
            <span className="font-numbers font-black text-lg sm:text-xl text-[#35C5E8] block mt-0.5 leading-none">
              {opponentsLabel}
            </span>
          </div>

          <div className="rounded-xl bg-[#0B1E38] border border-white/12 p-2.5 sm:p-3 landscape:p-2">
            <span className="text-[9px] sm:text-[10px] font-game uppercase text-white/55 flex items-center gap-1">
              <Shield className="w-3 h-3 text-[#FFC94A]" />
              {isSinglePlayer ? 'AI DIFFICULTY' : 'MODE'}
            </span>
            <span
              className="font-game font-black text-base sm:text-lg uppercase block mt-0.5 leading-none"
              style={{ color: isSinglePlayer ? diffMeta.accent : '#FFC94A' }}
            >
              {difficultyLabel}
            </span>
          </div>

          <div className="rounded-xl bg-[#0B1E38] border border-white/12 p-2.5 sm:p-3 landscape:p-2">
            <span className="text-[9px] sm:text-[10px] font-game uppercase text-white/55 flex items-center gap-1">
              <Trophy className="w-3 h-3 text-[#FF8138]" />
              FORMAT
            </span>
            <span className="font-game font-black text-xs sm:text-sm text-white block mt-0.5 leading-snug">
              {auctionModeShort} • {poolPlayerCount} Players
            </span>
            <span className="text-[10px] font-game text-[#FFC94A] block leading-tight">
              {poolTitle}
            </span>
          </div>
        </div>
      </div>

      {/* Primary Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        {isReturningUser ? (
          <button
            type="button"
            onClick={onSkipTutorial}
            data-testid="welcome-skip-tutorial-btn"
            className="arcade-btn arcade-btn-dark min-h-[48px] px-5 text-xs sm:text-sm text-[#35C5E8] border-[#35C5E8]/40 flex items-center justify-center gap-2 order-2 sm:order-1"
          >
            <FastForward className="w-4 h-4" />
            <span>SKIP TUTORIAL (RETURNING MANAGER)</span>
          </button>
        ) : (
          <p className="text-[11px] sm:text-xs font-game text-white/65 text-center sm:text-left order-2 sm:order-1">
            Quick pre-auction briefing before bidding opens — takes under 60 seconds.
          </p>
        )}

        <button
          type="button"
          onClick={onContinue}
          data-testid="welcome-continue-btn"
          className="arcade-btn arcade-btn-green min-h-[52px] px-8 text-sm sm:text-base font-black tracking-wider flex items-center justify-center gap-2.5 order-1 sm:order-2 shadow-[0_6px_0_#5E9911,0_12px_28px_rgba(184,243,74,0.35)]"
        >
          <span>CONTINUE</span>
          <ArrowRight className="w-5 h-5 text-[#071B35]" />
        </button>
      </div>
    </div>
  );
}
