'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Gavel,
  Hash,
  Layers,
  MessageSquarePlus,
  Users,
} from 'lucide-react';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { HeroAuctionIllustration } from '@/components/game/HeroAuctionIllustration';
import { TopNavigation } from '@/components/layout/TopNavigation';
import {
  GameRulesModal,
  HowToPlayModal,
  SetupRoomModal,
} from '@/components/game/GameModals';
import { FranchiseGuideModal } from '@/components/game/FranchiseGuideModal';
import { ProfileSettingsModal } from '@/components/game/ProfileSettingsModal';
import { FeedbackModal } from '@/components/common/FeedbackModal';
import { useAudio } from '@/context/AudioContext';

export default function HomePage() {
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [setupModalState, setSetupModalState] = useState<{
    isOpen: boolean;
    initialMode: 'create' | 'join';
  }>({ isOpen: false, initialMode: 'create' });
  const [showFranchiseGuide, setShowFranchiseGuide] = useState(false);
  const [showProfileSettings, setShowProfileSettings] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);

  const { playSound, playMusic, unlockAudio } = useAudio();

  const openSetupModal = (mode: 'create' | 'join') => {
    unlockAudio();
    playSound('button-click');
    playSound('modal-open');
    playMusic('main-menu');
    setSetupModalState({ isOpen: true, initialMode: mode });
  };

  const closeSetupModal = () => {
    setSetupModalState((prev) => ({ ...prev, isOpen: false }));
  };

  const handleOpenHowToPlay = () => {
    unlockAudio();
    playSound('button-click');
    playSound('modal-open');
    setShowHowToPlay(true);
  };

  const handleOpenRules = () => {
    unlockAudio();
    playSound('button-click');
    playSound('modal-open');
    setShowRules(true);
  };

  const handleOpenFranchiseGuide = () => {
    unlockAudio();
    playSound('button-click');
    playSound('modal-open');
    setShowFranchiseGuide(true);
  };

  const handleOpenProfile = () => {
    unlockAudio();
    playSound('button-click');
    playSound('modal-open');
    setShowProfileSettings(true);
  };

  const handleOpenFeedback = () => {
    unlockAudio();
    playSound('button-click');
    playSound('modal-open');
    setShowFeedback(true);
  };

  return (
    <div className="relative min-h-[100dvh] flex flex-col justify-between bg-[#061224] text-white select-none overflow-x-hidden">
      {/* Stadium Background Atmosphere */}
      <StadiumIllustration
        showCrowd={true}
        showPitch={true}
        showTowers={false}
        showFloatingDecor={false}
      />
      {/* Subtle scrim keeps mode cards & footer razor-sharp above background illustration */}
      <div
        className="absolute inset-0 bg-gradient-to-b from-[#061224]/35 via-[#07152A]/45 to-[#050C17]/88 pointer-events-none z-[1]"
        aria-hidden="true"
      />

      {/* Unified High-Utility Header */}
      <TopNavigation
        onOpenHowToPlay={handleOpenHowToPlay}
        onOpenRules={handleOpenRules}
        onOpenFranchiseGuide={handleOpenFranchiseGuide}
        onOpenProfile={handleOpenProfile}
      />

      {/* Compact, Zero-Duplication Home Canvas */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8 flex flex-col justify-center gap-5 sm:gap-7 lg:gap-8">
        {/* Hero Section: Single Focal Point + Balanced Stadium Gavel Illustration */}
        <section
          aria-label="Hero"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-10 items-center"
        >
          <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0F1E36]/85 border border-[#C7F36B]/30 mb-2.5 sm:mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B] animate-pulse" />
              <span className="font-game font-bold text-[10px] sm:text-[11px] tracking-[0.2em] text-[#C7F36B] uppercase">
                BUILD. BID. DOMINATE.
              </span>
            </div>

            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl xl:text-[5.25rem] text-white uppercase tracking-tight leading-[0.88] drop-shadow-[0_6px_18px_rgba(0,0,0,0.75)]">
              IPL BID <span className="text-[#C7F36B]">WARS</span>
            </h1>

            <p className="text-xs sm:text-sm lg:text-base text-slate-200/90 max-w-[460px] font-medium leading-relaxed mt-2 sm:mt-3">
              Manage a ₹100 Cr purse, outbid rivals on live gavel timers, and
              draft your dream squad.
            </p>

            {/* Mobile/Tablet Compact Gavel Illustration between Subtitle & CTAs */}
            <div className="lg:hidden my-2.5 sm:my-3.5 w-full flex justify-center">
              <HeroAuctionIllustration className="max-w-[210px] h-[100px] sm:max-w-[290px] sm:h-[146px]" />
            </div>

            {/* Unified 3-Tier Action Stack (Zero Duplicate CTAs) */}
            <div className="w-full max-w-md lg:max-w-[500px] mt-1 sm:mt-2 lg:mt-6 space-y-2.5 sm:space-y-3">
              {/* Tier 1: Flagship Primary CTA (Stadium Lime, Large >= 54px) */}
              <button
                type="button"
                onClick={() => openSetupModal('create')}
                data-testid="create-room-btn"
                className="stadium-btn-tier1 w-full text-sm sm:text-base gap-2.5"
              >
                <Gavel className="w-4 h-4 sm:w-5 sm:h-5 text-[#070E1A] shrink-0" />
                <span>Create Multiplayer Room</span>
                <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-[#070E1A] shrink-0" />
              </button>

              {/* Tier 2: Core Play Actions (Midnight Glass + Electric Cyan, 50px) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => openSetupModal('join')}
                  data-testid="join-room-btn"
                  className="stadium-btn-tier2 w-full text-xs sm:text-sm gap-2"
                >
                  <Hash className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  <span>Join with Code</span>
                </button>

                <Link
                  href="/single-player"
                  onClick={() => {
                    unlockAudio();
                    playSound('button-click');
                    playMusic('main-menu');
                  }}
                  data-testid="play-vs-ai-btn"
                  className="stadium-btn-tier2 w-full text-xs sm:text-sm gap-2"
                >
                  <Bot className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  <span>Play vs AI</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Desktop Stadium Gavel Illustration */}
          <div className="hidden lg:flex lg:col-span-5 items-center justify-center relative">
            <div
              className="absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.14)_0%,rgba(199,243,107,0.06)_45%,transparent_72%)] pointer-events-none"
              aria-hidden="true"
            />
            <HeroAuctionIllustration className="max-w-[420px] h-[255px] xl:max-w-[440px] xl:h-[270px]" />
          </div>
        </section>

        {/* Compact, Scannable Mode Highlights (No Duplicate Action Buttons) */}
        <section
          aria-label="Game Modes Overview"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4"
        >
          <article className="rounded-2xl bg-[#0B192E]/84 backdrop-blur-md border border-white/10 p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#C7F36B]/12 border border-[#C7F36B]/30 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5 text-[#C7F36B]" />
                </div>
                <div className="min-w-0">
                  <span className="block font-game font-bold text-[10px] tracking-[0.16em] text-[#C7F36B] uppercase">
                    2–10 Players • Live Sync
                  </span>
                  <h2 className="font-display text-2xl text-white uppercase tracking-wide leading-none mt-0.5 truncate">
                    Multiplayer Arena
                  </h2>
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
              Host a private auction lobby or jump in with a room code. Compete
              live with friends on synced gavel timers and real-time purse updates.
            </p>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 font-game font-semibold text-[11px] text-slate-200">
                ₹100 Cr Purse
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 font-game font-semibold text-[11px] text-slate-200">
                Room Codes
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 font-game font-semibold text-[11px] text-slate-200">
                Synced Timers
              </span>
            </div>
          </article>

          <article className="rounded-2xl bg-[#0B192E]/84 backdrop-blur-md border border-white/10 p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/35 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5 text-[#38BDF8]" />
                </div>
                <div className="min-w-0">
                  <span className="block font-game font-bold text-[10px] tracking-[0.16em] text-[#38BDF8] uppercase">
                    1–9 AI Opponents • 300 Players
                  </span>
                  <h2 className="font-display text-2xl text-white uppercase tracking-wide leading-none mt-0.5 truncate">
                    Solo vs AI
                  </h2>
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
              Pick your franchise, choose Easy, Medium, or Hard AI rivals, and
              draft across every player set instantly at your own pace.
            </p>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 font-game font-semibold text-[11px] text-slate-200">
                3 AI Tiers
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 font-game font-semibold text-[11px] text-slate-200">
                300 Players
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 font-game font-semibold text-[11px] text-slate-200">
                Instant Start
              </span>
            </div>
          </article>
        </section>
      </main>

      {/* Compact High-Contrast Utility Footer (No Duplicate Guide Pills) */}
      <footer className="relative z-20 px-4 sm:px-6 lg:px-8 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-[#050C17]/95 backdrop-blur-md border-t border-white/10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#C7F36B] shrink-0" />
            <span className="text-xs font-medium text-slate-300 truncate">
              Unofficial Cricket Auction Simulation
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/sets"
              onClick={() => playSound('button-click')}
              className="stadium-btn-tier3 gap-1.5"
            >
              <Layers className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Player Sets</span>
            </Link>
            <button
              type="button"
              onClick={handleOpenFeedback}
              data-testid="footer-feedback-btn"
              className="stadium-btn-tier3 gap-1.5"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Feedback</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        onClose={() => setShowHowToPlay(false)}
        onOpenPlayNow={() => openSetupModal('create')}
      />
      <GameRulesModal
        isOpen={showRules}
        onClose={() => setShowRules(false)}
      />
      <SetupRoomModal
        isOpen={setupModalState.isOpen}
        onClose={closeSetupModal}
        initialMode={setupModalState.initialMode}
      />
      <FranchiseGuideModal
        isOpen={showFranchiseGuide}
        onClose={() => setShowFranchiseGuide(false)}
      />
      <ProfileSettingsModal
        isOpen={showProfileSettings}
        onClose={() => setShowProfileSettings(false)}
        onOpenFranchiseGuide={() => setShowFranchiseGuide(true)}
      />
      <FeedbackModal
        isOpen={showFeedback}
        onClose={() => setShowFeedback(false)}
      />
    </div>
  );
}
