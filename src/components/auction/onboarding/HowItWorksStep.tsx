'use client';

import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Gavel,
  Globe,
  RotateCcw,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type { ConfiguredAuctionRules } from '@/lib/pre-auction-onboarding';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface HowItWorksStepProps {
  rules: ConfiguredAuctionRules;
}

interface RuleCardData {
  id: string;
  badge: string;
  title: string;
  accent: string;
  icon: React.ReactNode;
  highlightValue: string;
  points: string[];
  visualExample: React.ReactNode;
}

export function HowItWorksStep({ rules }: HowItWorksStepProps) {
  const { playSound } = useAudio();
  const [activeSlide, setActiveSlide] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

  const cards: RuleCardData[] = [
    {
      id: 'purse-bidding',
      badge: '1 • PURSE & LOTS',
      title: '₹100 Cr Purse & One-by-One Bidding',
      accent: '#B8F34A',
      icon: <Wallet className="w-5 h-5 text-[#B8F34A]" />,
      highlightValue: formatCrores(rules.startingPurseCrores),
      points: [
        `Every franchise begins with ${formatCrores(rules.startingPurseCrores)} to build a full squad.`,
        'Players enter the auction block one by one across Marquee & Sets A–P.',
        `Teams bid live before the ${rules.timerSeconds}s clock hits 0s — highest bidder wins!`,
      ],
      visualExample: (
        <div className="rounded-xl bg-[#071B35] border border-white/12 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-game">
            <span className="text-white/65 uppercase">LIVE LOT FLOW</span>
            <span className="text-[#B8F34A] font-black">HIGHEST BID WINS</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-numbers font-bold flex-wrap">
            <span className="px-2 py-1 rounded-lg bg-[#102542] border border-[#35C5E8]/40 text-[#35C5E8]">
              1. Player Appears
            </span>
            <ArrowRight className="w-3 h-3 text-white/40 shrink-0" />
            <span className="px-2 py-1 rounded-lg bg-[#102542] border border-[#FFC94A]/40 text-[#FFC94A]">
              2. Teams Bid
            </span>
            <ArrowRight className="w-3 h-3 text-white/40 shrink-0" />
            <span className="px-2 py-1 rounded-lg bg-[#B8F34A]/20 border border-[#B8F34A]/50 text-[#B8F34A]">
              3. SOLD!
            </span>
          </div>
        </div>
      ),
    },
    {
      id: 'increments',
      badge: '2 • BID INCREMENTS',
      title: 'Two-Tier Bidding Increments',
      accent: '#FFC94A',
      icon: <TrendingUp className="w-5 h-5 text-[#FFC94A]" />,
      highlightValue: '+₹10 L / +₹25 L',
      points: [
        'Below ₹1 Crore: every raise increases the bid by +₹10 Lakh.',
        'At or above ₹1 Crore: every raise increases the bid by +₹25 Lakh.',
        'Base prices start at ₹50 L, ₹1.00 Cr, or ₹2.00 Cr.',
      ],
      visualExample: (
        <div className="rounded-xl bg-[#071B35] border border-white/12 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10px] font-numbers">
            <span className="font-game font-bold text-[#35C5E8] uppercase">
              Under ₹1 Cr (+₹10 L)
            </span>
            <div className="flex items-center gap-1 font-bold text-white flex-wrap justify-end">
              <span className="px-1.5 py-0.5 rounded bg-[#102542]">₹50 L</span>
              <span className="text-[#35C5E8]">→</span>
              <span className="px-1.5 py-0.5 rounded bg-[#102542]">₹60 L</span>
              <span className="text-[#35C5E8]">→</span>
              <span className="px-1.5 py-0.5 rounded bg-[#102542]">₹90 L</span>
              <span className="text-[#35C5E8]">→</span>
              <span className="px-1.5 py-0.5 rounded bg-[#35C5E8]/20 text-[#35C5E8]">
                ₹1.00 Cr
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 text-[10px] font-numbers pt-1.5 border-t border-white/10">
            <span className="font-game font-bold text-[#B8F34A] uppercase">
              ₹1 Cr+ (+₹25 L)
            </span>
            <div className="flex items-center gap-1 font-bold text-white flex-wrap justify-end">
              <span className="px-1.5 py-0.5 rounded bg-[#102542]">₹1.00 Cr</span>
              <span className="text-[#B8F34A]">→</span>
              <span className="px-1.5 py-0.5 rounded bg-[#102542]">₹1.25 Cr</span>
              <span className="text-[#B8F34A]">→</span>
              <span className="px-1.5 py-0.5 rounded bg-[#B8F34A]/20 text-[#B8F34A]">
                ₹1.50 Cr
              </span>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'squad-overseas',
      badge: '3 • SQUAD & OVERSEAS',
      title: 'Squad Size & Overseas Rules',
      accent: '#35C5E8',
      icon: <Users className="w-5 h-5 text-[#35C5E8]" />,
      highlightValue: `${rules.minSquadSize}–${rules.maxSquadSize} Players`,
      points: [
        `Maximum Squad Size: ${rules.maxSquadSize} players total — bids lock once full.`,
        `Minimum Squad Target: ${rules.minSquadSize} players (plan your purse to afford at least ${rules.minSquadSize} slots).`,
        `Overseas Restriction: max ${rules.maxOverseasPlayers} overseas players per franchise (enforced by server).`,
      ],
      visualExample: (
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-xl bg-[#071B35] border border-[#35C5E8]/35 p-2">
            <span className="block text-[9px] font-game uppercase text-white/55">
              MIN TARGET
            </span>
            <span className="font-numbers font-black text-base text-[#35C5E8]">
              {rules.minSquadSize}
            </span>
          </div>
          <div className="rounded-xl bg-[#071B35] border border-[#B8F34A]/35 p-2">
            <span className="block text-[9px] font-game uppercase text-white/55">
              MAX SQUAD
            </span>
            <span className="font-numbers font-black text-base text-[#B8F34A]">
              {rules.maxSquadSize}
            </span>
          </div>
          <div className="rounded-xl bg-[#071B35] border border-[#FFC94A]/35 p-2">
            <span className="block text-[9px] font-game uppercase text-white/55 flex items-center justify-center gap-0.5">
              <Globe className="w-2.5 h-2.5 text-[#FFC94A]" /> MAX OS
            </span>
            <span className="font-numbers font-black text-base text-[#FFC94A]">
              {rules.maxOverseasPlayers}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: 'unsold-reauction',
      badge: '4 • UNSOLD & SET O',
      title: 'Unsold Players & Re-Auction Pool',
      accent: '#FF8138',
      icon: <RotateCcw className="w-5 h-5 text-[#FF8138]" />,
      highlightValue: 'Set O Pool',
      points: [
        'If no team bids before time expires, the player is marked UNSOLD (₹0 spent).',
        'Capped main-pool unsold players enter Set O (Re-Auction Pool) for a second chance.',
        'You can also re-auction an unsold lot right away or browse Set O later.',
      ],
      visualExample: (
        <div className="rounded-xl bg-[#071B35] border border-white/12 p-2.5 flex items-center justify-between gap-2 text-[10px] font-game">
          <span className="px-2 py-1 rounded-lg bg-[#FF5D68]/20 border border-[#FF5D68]/45 text-[#FF9CA3] font-black">
            0 BIDS → UNSOLD
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-white/45 shrink-0" />
          <span className="px-2 py-1 rounded-lg bg-[#FF8138]/20 border border-[#FF8138]/45 text-[#FFC94A] font-black">
            SET O RE-AUCTION POOL
          </span>
        </div>
      ),
    },
  ];

  const goSlide = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(cards.length - 1, nextIdx));
    if (clamped !== activeSlide) {
      playSound('selection');
      setActiveSlide(clamped);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const dx = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(dx) >= 42) {
      goSlide(dx < 0 ? activeSlide + 1 : activeSlide - 1);
    }
  };

  return (
    <div
      data-testid="onboarding-rules-step"
      className="w-full max-w-5xl mx-auto space-y-3 sm:space-y-4 landscape:space-y-2.5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-game font-black uppercase tracking-widest text-[#FFC94A]">
            <Gavel className="w-3.5 h-3.5" />
            <span>STEP 2 • AUCTION RULES</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl landscape:text-2xl text-white uppercase tracking-wide leading-none mt-0.5">
            HOW THE AUCTION WORKS
          </h2>
        </div>

        <p className="text-[11px] sm:text-xs font-game text-white/70">
          Swipe cards on mobile or review all 4 rule pillars below.
        </p>
      </div>

      {/* MOBILE PORTRAIT: Swipeable Tutorial Card Carousel */}
      <div className="sm:hidden landscape:hidden space-y-2.5">
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          data-testid="rules-swipe-container"
          className="overflow-hidden rounded-2xl"
        >
          <div
            className="flex transition-transform duration-300 ease-out"
            style={{ transform: `translateX(-${activeSlide * 100}%)` }}
          >
            {cards.map((card) => (
              <div key={card.id} className="w-full shrink-0 pr-0.5">
                <RuleCard card={card} />
              </div>
            ))}
          </div>
        </div>

        {/* Swipe Dots + Prev/Next */}
        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            disabled={activeSlide === 0}
            onClick={() => goSlide(activeSlide - 1)}
            className="min-h-[40px] px-3 rounded-xl bg-[#0D213D] border border-white/15 text-xs font-game font-bold text-white disabled:opacity-35 flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>

          <div className="flex items-center gap-1.5">
            {cards.map((c, idx) => (
              <button
                key={c.id}
                type="button"
                onClick={() => goSlide(idx)}
                aria-label={`View rule card ${idx + 1}`}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  idx === activeSlide
                    ? 'w-7 bg-[#B8F34A]'
                    : 'w-2.5 bg-white/25'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            disabled={activeSlide === cards.length - 1}
            onClick={() => goSlide(activeSlide + 1)}
            className="min-h-[40px] px-3 rounded-xl bg-[#0D213D] border border-white/15 text-xs font-game font-bold text-white disabled:opacity-35 flex items-center gap-1 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TABLET, LANDSCAPE & DESKTOP: Visual 2x2 Grid */}
      <div className="hidden sm:grid landscape:grid grid-cols-1 sm:grid-cols-2 gap-3 landscape:gap-2.5">
        {cards.map((card) => (
          <RuleCard key={card.id} card={card} />
        ))}
      </div>
    </div>
  );
}

function RuleCard({ card }: { card: RuleCardData }) {
  return (
    <article
      className="game-card p-3.5 sm:p-4 landscape:p-3 border-2 bg-[#071B35]/94 flex flex-col justify-between gap-3 h-full"
      style={{ borderColor: `${card.accent}55` }}
    >
      <div className="space-y-2.5 landscape:space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-9 h-9 landscape:w-8 landscape:h-8 rounded-xl flex items-center justify-center border shrink-0"
              style={{
                backgroundColor: `${card.accent}18`,
                borderColor: `${card.accent}50`,
              }}
            >
              {card.icon}
            </div>
            <div className="min-w-0">
              <span
                className="text-[9px] font-game font-black uppercase tracking-wider block"
                style={{ color: card.accent }}
              >
                {card.badge}
              </span>
              <h3 className="font-game font-black text-sm sm:text-base landscape:text-xs text-white leading-tight truncate">
                {card.title}
              </h3>
            </div>
          </div>

          <span
            className="px-2 py-0.5 rounded-lg bg-[#0B1E38] border text-[10px] font-numbers font-black shrink-0"
            style={{
              borderColor: `${card.accent}50`,
              color: card.accent,
            }}
          >
            {card.highlightValue}
          </span>
        </div>

        <ul className="space-y-1.5 text-xs landscape:text-[11px] text-white/80 leading-snug">
          {card.points.map((pt) => (
            <li key={pt} className="flex items-start gap-2">
              <span
                className="font-black mt-0.5 shrink-0"
                style={{ color: card.accent }}
              >
                •
              </span>
              <span>{pt}</span>
            </li>
          ))}
        </ul>
      </div>

      {card.visualExample}
    </article>
  );
}
