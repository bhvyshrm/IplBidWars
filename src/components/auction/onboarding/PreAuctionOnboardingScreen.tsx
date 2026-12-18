'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, FastForward } from 'lucide-react';
import { AudioControlPill } from '@/components/audio/AudioControlPill';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { WelcomeStep } from '@/components/auction/onboarding/WelcomeStep';
import { HowItWorksStep } from '@/components/auction/onboarding/HowItWorksStep';
import { InteractiveControlsStep } from '@/components/auction/onboarding/InteractiveControlsStep';
import { OpponentsStep } from '@/components/auction/onboarding/OpponentsStep';
import { PoolPreviewStep } from '@/components/auction/onboarding/PoolPreviewStep';
import { ReadyCheckStep } from '@/components/auction/onboarding/ReadyCheckStep';
import { useAudio } from '@/context/AudioContext';
import type { PoolBriefingData } from '@/lib/pool-briefing';
import {
  buildSessionOnboardingKey,
  getConfiguredAuctionRules,
  hasCompletedOnboardingTutorial,
  loadSessionOnboardingStep,
  markOnboardingTutorialCompleted,
  ONBOARDING_STEPS,
  saveSessionOnboardingStep,
  type OnboardingStep,
} from '@/lib/pre-auction-onboarding';
import type {
  AuctionFranchiseState,
  AuctionStateSnapshot,
} from '@/lib/realtime/auction-types';
import type { Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';

interface PreAuctionOnboardingScreenProps {
  roomCode: string;
  auction: AuctionStateSnapshot;
  briefing: PoolBriefingData;
  catalogPlayers: Player[];
  userFranchise?: AuctionFranchiseState;
  managerName: string;
  isSinglePlayer: boolean;
  isDemo: boolean;
  aiOpponentCount: number;
  aiDifficulty: string | null;
  canStartAuction: boolean;
  isStarting: boolean;
  onStartAuction: () => void;
  onInspectPlayer: (player: Player) => void;
  onRequestExit: () => void;
}

export function PreAuctionOnboardingScreen({
  roomCode,
  auction,
  briefing,
  catalogPlayers,
  userFranchise,
  managerName,
  isSinglePlayer,
  isDemo,
  aiOpponentCount,
  aiDifficulty,
  canStartAuction,
  isStarting,
  onStartAuction,
  onInspectPlayer,
  onRequestExit,
}: PreAuctionOnboardingScreenProps) {
  const { playSound, unlockAudio } = useAudio();
  const mainRef = useRef<HTMLElement | null>(null);

  const sessionKey = useMemo(
    () => buildSessionOnboardingKey(auction),
    [auction]
  );

  const [isReturningUser, setIsReturningUser] = useState(false);
  const [currentStep, setCurrentStep] = useState<OnboardingStep>(() => {
    const saved = loadSessionOnboardingStep(sessionKey);
    return saved ?? 'welcome';
  });

  useEffect(() => {
    setIsReturningUser(hasCompletedOnboardingTutorial());
  }, []);

  useEffect(() => {
    const saved = loadSessionOnboardingStep(sessionKey);
    if (saved) {
      setCurrentStep(saved);
    } else {
      setCurrentStep('welcome');
    }
  }, [sessionKey]);

  const rules = useMemo(
    () => getConfiguredAuctionRules(auction, userFranchise),
    [auction, userFranchise]
  );

  const samplePlayer = useMemo(() => {
    return (
      briefing.players[0] ??
      catalogPlayers.find((p) => p.id === auction.currentPlayerId) ??
      catalogPlayers[0] ??
      null
    );
  }, [briefing.players, catalogPlayers, auction.currentPlayerId]);

  const rivalFranchise = useMemo(
    () => auction.franchises.find((f) => f.id !== userFranchise?.id),
    [auction.franchises, userFranchise?.id]
  );

  const currentIdx = Math.max(
    0,
    ONBOARDING_STEPS.findIndex((s) => s.id === currentStep)
  );

  const goToStep = (next: OnboardingStep) => {
    unlockAudio();
    playSound('page-transition');
    if (next === 'opponents' || next === 'pool' || next === 'ready') {
      markOnboardingTutorialCompleted();
      setIsReturningUser(true);
    }
    setCurrentStep(next);
    saveSessionOnboardingStep(sessionKey, next);
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSkipTutorial = () => {
    unlockAudio();
    playSound('button-click');
    markOnboardingTutorialCompleted();
    setIsReturningUser(true);
    setCurrentStep('ready');
    saveSessionOnboardingStep(sessionKey, 'ready');
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleStartFromReady = () => {
    unlockAudio();
    playSound('button-click');
    markOnboardingTutorialCompleted();
    saveSessionOnboardingStep(sessionKey, 'ready');
    onStartAuction();
  };

  const showSkipInHeader =
    currentStep === 'welcome' ||
    currentStep === 'rules' ||
    currentStep === 'controls';

  const showMiddleFooter =
    currentStep !== 'welcome' && currentStep !== 'ready';

  return (
    <div
      role="region"
      aria-label="Pre-Auction Onboarding and Ready Room"
      data-testid="pre-auction-onboarding-screen"
      className="relative min-h-[100dvh] h-[100dvh] w-full flex flex-col justify-between bg-[#061325] text-white select-none overflow-hidden"
    >
      <StadiumIllustration showCrowd={true} showPitch={true} />

      {/* Ambient Floodlight Overlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_15%,rgba(53,197,232,0.12)_0%,rgba(6,19,37,0.45)_60%,rgba(4,12,24,0.82)_100%)]"
      />

      {/* 1. COMPACT SAFE-AREA TOP HEADER + STEPPER */}
      <header className="relative z-20 shrink-0 bg-[#051021]/92 border-b border-white/15 backdrop-blur-md pt-[max(0.45rem,env(safe-area-inset-top))] pl-[max(0.65rem,env(safe-area-inset-left))] pr-[max(0.65rem,env(safe-area-inset-right))]">
        <div className="max-w-7xl mx-auto py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playSound('button-click');
                onRequestExit();
              }}
              data-testid="onboarding-exit-btn"
              className="h-9 px-2.5 rounded-xl bg-[#0D213D] border border-white/15 hover:border-[#FF5D68] text-white/85 flex items-center gap-1 text-xs font-game font-bold shrink-0 cursor-pointer"
              aria-label="Exit auction"
            >
              <ArrowLeft className="w-4 h-4 text-[#FF5D68]" />
              <span className="hidden sm:inline">EXIT</span>
            </button>

            <span className="font-numbers font-black text-xs text-[#FFC94A] px-2 py-1 rounded-lg bg-[#0D213D] border border-white/15 shrink-0">
              #{roomCode}
            </span>

            {/* Compact Stepper (Desktop / Tablet / Landscape) */}
            <nav
              aria-label="Pre-auction steps"
              className="hidden md:flex items-center gap-1 ml-1"
            >
              {ONBOARDING_STEPS.map((s, idx) => {
                const isActive = s.id === currentStep;
                const isPast = idx < currentIdx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => goToStep(s.id)}
                    data-testid={`step-nav-${s.id}`}
                    className={`px-2 py-1 rounded-lg text-[10px] font-game font-black uppercase flex items-center gap-1 border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#B8F34A] text-[#071B35] border-[#D6FFA3]'
                        : isPast
                        ? 'bg-[#0D213D] text-[#B8F34A] border-[#B8F34A]/35'
                        : 'bg-[#0B1B32] text-white/60 border-white/12 hover:text-white'
                    }`}
                  >
                    {isPast ? (
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    ) : (
                      <span>{s.number}.</span>
                    )}
                    <span>{s.shortLabel}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="md:hidden px-2 py-1 rounded-lg bg-[#0D213D] border border-white/15 text-[10px] font-numbers font-black text-[#B8F34A]">
              {currentIdx + 1}/{ONBOARDING_STEPS.length}
            </span>

            {showSkipInHeader && (
              <button
                type="button"
                onClick={handleSkipTutorial}
                data-testid="header-skip-tutorial-btn"
                className="h-9 px-2.5 rounded-xl bg-[#0D213D] border border-[#35C5E8]/40 hover:border-[#35C5E8] text-[10px] sm:text-xs font-game font-bold text-[#35C5E8] flex items-center gap-1 cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">SKIP TUTORIAL</span>
                <span className="xs:hidden">SKIP</span>
              </button>
            )}

            <AudioControlPill compact />
          </div>
        </div>

        {/* Mobile Step Dots Strip */}
        <div className="md:hidden max-w-7xl mx-auto pb-1.5 flex items-center justify-center gap-1.5">
          {ONBOARDING_STEPS.map((s, idx) => {
            const isActive = s.id === currentStep;
            const isPast = idx < currentIdx;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(s.id)}
                aria-label={`Go to step ${s.number}: ${s.label}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  isActive
                    ? 'w-7 bg-[#B8F34A]'
                    : isPast
                    ? 'w-3.5 bg-[#B8F34A]/55'
                    : 'w-2.5 bg-white/20'
                }`}
              />
            );
          })}
        </div>
      </header>

      {/* 2. SCROLLABLE STEP CONTENT */}
      <main
        ref={mainRef}
        className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] py-3 sm:py-5 landscape:py-2.5 flex flex-col"
      >
        <div
          key={currentStep}
          className="my-auto w-full animate-in fade-in duration-200"
        >
          {currentStep === 'welcome' && (
            <WelcomeStep
              roomCode={roomCode}
              managerName={managerName}
              userFranchise={userFranchise}
              isSinglePlayer={isSinglePlayer}
              isDemo={isDemo}
              aiOpponentCount={aiOpponentCount}
              totalFranchises={auction.franchises.length}
              aiDifficulty={aiDifficulty}
              rules={rules}
              poolTitle={briefing.title}
              poolPlayerCount={briefing.stats.totalPlayers}
              isReturningUser={isReturningUser}
              onContinue={() => goToStep('rules')}
              onSkipTutorial={handleSkipTutorial}
            />
          )}

          {currentStep === 'rules' && <HowItWorksStep rules={rules} />}

          {currentStep === 'controls' && (
            <InteractiveControlsStep
              samplePlayer={samplePlayer}
              userFranchise={userFranchise}
              rivalFranchise={rivalFranchise}
              rules={rules}
              onSkipTutorial={handleSkipTutorial}
            />
          )}

          {currentStep === 'opponents' && (
            <OpponentsStep
              franchises={auction.franchises}
              userFranchiseId={userFranchise?.id}
              isSinglePlayer={isSinglePlayer}
              isDemo={isDemo}
              aiDifficulty={aiDifficulty}
            />
          )}

          {currentStep === 'pool' && (
            <PoolPreviewStep
              briefing={briefing}
              onInspectPlayer={onInspectPlayer}
            />
          )}

          {currentStep === 'ready' && (
            <ReadyCheckStep
              managerName={managerName}
              userFranchise={userFranchise}
              franchises={auction.franchises}
              isSinglePlayer={isSinglePlayer}
              isDemo={isDemo}
              aiDifficulty={aiDifficulty}
              briefing={briefing}
              rules={rules}
              canStartAuction={canStartAuction}
              isStarting={isStarting}
              onStartAuction={handleStartFromReady}
              onReviewRules={() => goToStep('rules')}
            />
          )}
        </div>
      </main>

      {/* 3. PINNED SAFE-AREA NAVIGATION FOOTER (Steps 2-5) */}
      {showMiddleFooter && (
        <footer className="relative z-20 shrink-0 bg-[#051021]/95 border-t border-white/15 backdrop-blur-lg pb-[max(0.55rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
          <div className="max-w-5xl mx-auto py-2.5 landscape:py-2 flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => {
                const prev = ONBOARDING_STEPS[Math.max(0, currentIdx - 1)];
                if (prev) goToStep(prev.id);
              }}
              data-testid="onboarding-back-btn"
              className="arcade-btn arcade-btn-dark min-h-[46px] landscape:min-h-[40px] px-4 sm:px-5 text-xs sm:text-sm flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>BACK</span>
            </button>

            {userFranchise && (
              <div className="hidden sm:flex items-center gap-2 text-xs font-game">
                <FranchiseBadge
                  shortName={userFranchise.shortName}
                  primaryColor={userFranchise.primaryColor}
                  secondaryColor={userFranchise.secondaryColor}
                  textColor={userFranchise.textColor}
                  size="xs"
                />
                <span className="font-black text-white">
                  {userFranchise.shortName}
                </span>
                <span className="font-numbers font-bold text-[#B8F34A]">
                  {formatCrores(userFranchise.purse)}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const next =
                  ONBOARDING_STEPS[
                    Math.min(ONBOARDING_STEPS.length - 1, currentIdx + 1)
                  ];
                if (next) goToStep(next.id);
              }}
              data-testid="onboarding-next-btn"
              className="arcade-btn arcade-btn-green min-h-[46px] landscape:min-h-[40px] px-6 sm:px-8 text-xs sm:text-sm font-black tracking-wider flex items-center gap-2"
            >
              <span>
                {currentStep === 'pool'
                  ? 'PROCEED TO READY CHECK'
                  : 'NEXT'}
              </span>
              <ArrowRight className="w-4 h-4 text-[#071B35]" />
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
