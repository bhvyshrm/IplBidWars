'use client';

import React from 'react';
import { Bot, CheckCircle2, MapPin, Shield, Swords, Users } from 'lucide-react';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import {
  DIFFICULTY_MODE_DETAILS,
  getPublicFranchisePersonality,
} from '@/lib/ai/franchise-personalities';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { formatCrores } from '@/lib/utils';

interface OpponentsStepProps {
  franchises: AuctionFranchiseState[];
  userFranchiseId?: string | null;
  isSinglePlayer: boolean;
  isDemo: boolean;
  aiDifficulty: string | null;
}

const DIFFICULTY_TIERS: {
  id: 'easy' | 'medium' | 'hard';
  label: string;
  accent: string;
  blurb: string;
}[] = [
  {
    id: 'easy',
    label: 'Easy',
    accent: DIFFICULTY_MODE_DETAILS.easy.accent,
    blurb: 'Measured AI competition with room for bargain steals.',
  },
  {
    id: 'medium',
    label: 'Medium',
    accent: DIFFICULTY_MODE_DETAILS.medium.accent,
    blurb: 'Balanced squad-building tactics and realistic bidding battles.',
  },
  {
    id: 'hard',
    label: 'Hard',
    accent: DIFFICULTY_MODE_DETAILS.hard.accent,
    blurb: 'Relentless rivals that contest star players and key roles fiercely.',
  },
];

export function OpponentsStep({
  franchises,
  userFranchiseId,
  isSinglePlayer,
  isDemo,
  aiDifficulty,
}: OpponentsStepProps) {
  const normalizedDifficulty = (aiDifficulty ?? 'medium').toLowerCase() as
    | 'easy'
    | 'medium'
    | 'hard';

  const rivalFranchises = franchises.filter((f) => f.id !== userFranchiseId);
  const myFranchise = franchises.find((f) => f.id === userFranchiseId);

  const orderedFranchises = myFranchise
    ? [myFranchise, ...rivalFranchises]
    : franchises;

  return (
    <div
      data-testid="onboarding-opponents-step"
      className="w-full max-w-5xl mx-auto space-y-3 sm:space-y-4 landscape:space-y-2.5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-game font-black uppercase tracking-widest text-[#FF8138]">
            {isSinglePlayer ? (
              <Bot className="w-3.5 h-3.5" />
            ) : (
              <Users className="w-3.5 h-3.5" />
            )}
            <span>
              STEP 4 • {isSinglePlayer ? 'COMPUTER OPPONENTS' : 'PARTICIPATING FRANCHISES'}
            </span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl landscape:text-2xl text-white uppercase tracking-wide leading-none mt-0.5">
            {isSinglePlayer
              ? `MEET YOUR ${rivalFranchises.length} AI RIVALS`
              : `${franchises.length} FRANCHISES IN THE ARENA`}
          </h2>
        </div>

        <p className="text-[11px] sm:text-xs font-game text-white/75 max-w-md">
          {isSinglePlayer || isDemo
            ? 'Computer franchises follow distinct team identities and may compete aggressively for high-impact players.'
            : 'Every manager enters with an equal purse and competes live for the same player pool.'}
        </p>
      </div>

      {/* Selected AI Difficulty Strip (for Solo / AI sessions) */}
      {(isSinglePlayer || isDemo) && (
        <div
          data-testid="opponents-difficulty-strip"
          className="game-card p-3 sm:p-3.5 landscape:p-2.5 border border-[#FFC94A]/40 bg-[#071B35]/92 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-game font-black uppercase tracking-wider text-[#FFC94A] flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              SELECTED AUCTION DIFFICULTY
            </span>
            <span className="text-[10px] font-game text-white/60">
              {rivalFranchises.length} Computer Teams • Equal ₹100 Cr Purse
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {DIFFICULTY_TIERS.map((tier) => {
              const isActive =
                isSinglePlayer && normalizedDifficulty === tier.id;
              return (
                <div
                  key={tier.id}
                  data-testid={`difficulty-badge-${tier.id}`}
                  className={`rounded-xl p-2 sm:p-2.5 border-2 transition-all ${
                    isActive
                      ? 'bg-white/10'
                      : 'bg-[#0B1E38]/75 border-white/10 opacity-55'
                  }`}
                  style={
                    isActive
                      ? {
                          borderColor: tier.accent,
                          boxShadow: `0 0 16px ${tier.accent}35`,
                        }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="font-game font-black text-xs sm:text-sm uppercase"
                      style={{ color: tier.accent }}
                    >
                      {tier.label}
                    </span>
                    {isActive && (
                      <CheckCircle2
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: tier.accent }}
                      />
                    )}
                  </div>
                  <p className="text-[10px] font-game text-white/75 leading-snug mt-0.5 hidden sm:block landscape:block">
                    {tier.blurb}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Participating Franchises Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 landscape:gap-2">
        {orderedFranchises.map((f) => {
          const isUser = f.id === userFranchiseId;
          const profile = getPublicFranchisePersonality(f.id);

          return (
            <article
              key={f.id}
              data-testid={`opponent-card-${f.id}`}
              className="rounded-2xl p-3 sm:p-3.5 landscape:p-2.5 bg-[#071B35]/94 border-2 flex flex-col justify-between gap-2"
              style={{
                borderColor: isUser ? '#B8F34A' : `${f.primaryColor}85`,
              }}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FranchiseBadge
                      shortName={f.shortName}
                      primaryColor={f.primaryColor}
                      secondaryColor={f.secondaryColor}
                      textColor={f.textColor}
                      size="sm"
                      isActive={isUser}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-game font-black text-xs sm:text-sm text-white truncate">
                          {f.name}
                        </h3>
                      </div>
                      <p className="text-[10px] font-game text-white/60 flex items-center gap-1 truncate">
                        <MapPin className="w-2.5 h-2.5 text-[#35C5E8] shrink-0" />
                        <span>{f.city}</span>
                        <span>•</span>
                        <span className="text-[#B8F34A] font-numbers font-bold">
                          {formatCrores(f.purse)}
                        </span>
                      </p>
                    </div>
                  </div>

                  {isUser ? (
                    <span className="px-2 py-0.5 rounded-md bg-[#B8F34A] text-[#071B35] text-[9px] font-game font-black uppercase shrink-0">
                      YOU
                    </span>
                  ) : f.isAi || isSinglePlayer ? (
                    <span className="px-2 py-0.5 rounded-md bg-[#FF8138]/20 border border-[#FF8138]/50 text-[#FF8138] text-[9px] font-game font-black uppercase shrink-0">
                      AI RIVAL
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md bg-[#35C5E8]/20 border border-[#35C5E8]/50 text-[#35C5E8] text-[9px] font-game font-black uppercase shrink-0">
                      {f.managerName ?? 'RIVAL'}
                    </span>
                  )}
                </div>

                {isUser ? (
                  <p className="text-[11px] font-game text-white/75 leading-snug">
                    {f.motto} — Your franchise enters with{' '}
                    {formatCrores(f.purse)} to outsmart the room.
                  </p>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 text-[10px] font-game font-bold text-[#FFC94A]">
                      <Swords className="w-3 h-3 shrink-0" />
                      <span className="truncate">{profile.personalityName}</span>
                    </div>
                    <p className="text-[11px] text-white/70 leading-snug line-clamp-2">
                      {profile.shortDescription}
                    </p>
                  </>
                )}
              </div>

              {!isUser && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {profile.strategicTendencies.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded bg-[#0B1E38] border border-white/12 text-[9px] font-game font-bold text-[#35C5E8]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
