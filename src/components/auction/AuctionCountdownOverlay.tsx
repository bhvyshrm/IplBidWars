'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { GameLogo } from '@/components/game/GameLogo';
import { AudioControlPill } from '@/components/audio/AudioControlPill';
import { useAudio } from '@/context/AudioContext';

interface AuctionCountdownOverlayProps {
  poolBadge: string;
  poolTitle: string;
  playerCount: number;
  countdownEndsAt: string | null;
  serverClockOffsetMs?: number;
  onCountdownComplete: () => void;
}

const FINAL_CALLOUT_HOLD_MS = 650;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}

export function AuctionCountdownOverlay({
  poolBadge,
  poolTitle,
  playerCount,
  countdownEndsAt,
  serverClockOffsetMs = 0,
  onCountdownComplete,
}: AuctionCountdownOverlayProps) {
  const {
    startCrowdAmbience,
    stopCrowdAmbience,
    playBroadcastCountdownTick,
    playOpeningAnnouncement,
    stopCountdown,
  } = useAudio();
  const reducedMotion = usePrefersReducedMotion();

  const computeInitialSeconds = (): number => {
    if (!countdownEndsAt) return 5;
    const endMs = Date.parse(countdownEndsAt);
    if (Number.isNaN(endMs)) return 5;
    const diffMs = endMs - (Date.now() + serverClockOffsetMs);
    return Math.max(0, Math.min(5, Math.ceil(diffMs / 1000)));
  };

  const [secondsLeft, setSecondsLeft] = useState<number>(computeInitialSeconds);
  const [showGoMessage, setShowGoMessage] = useState<boolean>(
    computeInitialSeconds() === 0
  );

  const lastBeepedSecondRef = useRef<number | null>(null);
  const completedRef = useRef<boolean>(false);
  const onCompleteRef = useRef(onCountdownComplete);
  onCompleteRef.current = onCountdownComplete;

  useEffect(() => {
    startCrowdAmbience();
    return () => {
      stopCountdown();
      stopCrowdAmbience();
    };
  }, [startCrowdAmbience, stopCountdown, stopCrowdAmbience]);

  useEffect(() => {
    completedRef.current = false;
    const initial = computeInitialSeconds();
    setSecondsLeft(initial);
    setShowGoMessage(initial === 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdownEndsAt]);

  useEffect(() => {
    let finishTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackEndMs = Date.now() + 5000;
    if (countdownEndsAt) {
      const parsed = Date.parse(countdownEndsAt);
      if (!Number.isNaN(parsed)) {
        fallbackEndMs = parsed;
      }
    }

    const updateTick = () => {
      const syncedNow = Date.now() + serverClockOffsetMs;
      const remainingMs = fallbackEndMs - syncedNow;
      const nextSec = Math.max(0, Math.min(5, Math.ceil(remainingMs / 1000)));

      setSecondsLeft(nextSec);

      if (nextSec > 0 && lastBeepedSecondRef.current !== nextSec) {
        lastBeepedSecondRef.current = nextSec;
        playBroadcastCountdownTick(nextSec);
      }

      if (nextSec === 0 && !completedRef.current) {
        completedRef.current = true;
        setShowGoMessage(true);
        stopCountdown();
        playOpeningAnnouncement();
        finishTimer = setTimeout(() => {
          stopCrowdAmbience();
          onCompleteRef.current();
        }, FINAL_CALLOUT_HOLD_MS);
      }
    };

    updateTick();
    const interval = setInterval(updateTick, 100);

    return () => {
      clearInterval(interval);
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [
    countdownEndsAt,
    serverClockOffsetMs,
    playBroadcastCountdownTick,
    playOpeningAnnouncement,
    stopCountdown,
    stopCrowdAmbience,
  ]);

  const accentColor =
    showGoMessage
      ? '#B8F34A'
      : secondsLeft <= 2
      ? '#FF8138'
      : secondsLeft <= 3
      ? '#FFC94A'
      : '#35C5E8';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-live="assertive"
      aria-label={`Auction countdown for ${poolTitle}`}
      data-testid="auction-countdown-overlay"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#030A14]/96 text-white select-none overflow-hidden pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
    >
      {/* Dimmed Night Stadium Backdrop */}
      <div className="absolute inset-0 opacity-55 pointer-events-none">
        <StadiumIllustration showCrowd={true} showPitch={true} />
      </div>

      {/* Dimming Vignette & Broadcast Floodlight Cones */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(53,197,232,0.14)_0%,rgba(3,10,20,0.88)_65%,rgba(2,6,14,0.98)_100%)]"
      />

      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none overflow-hidden"
        >
          <div
            className="absolute -top-16 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full blur-[110px] transition-colors duration-300 opacity-30"
            style={{ backgroundColor: accentColor }}
          />
        </div>
      )}

      {/* Top Broadcast Utility Bar with Mute Control */}
      <div className="relative z-20 max-w-6xl w-full mx-auto flex items-center justify-between gap-2 px-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <GameLogo size="sm" />
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0D213D]/90 border border-[#FFC94A]/45 text-[10px] font-game font-black uppercase tracking-widest text-[#FFC94A]">
            <Sparkles className="w-3 h-3" />
            LIVE BROADCAST INTRO
          </span>
        </div>

        <AudioControlPill compact />
      </div>

      {/* Center Stage: Pool Header + 5..1 Countdown OR LET THE BIDDING BEGIN! */}
      <div className="relative z-20 flex-1 flex flex-col items-center justify-center text-center px-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0D213D]/90 border border-[#35C5E8]/45 text-xs font-game font-black uppercase tracking-wider text-[#35C5E8] mb-2 sm:mb-3 landscape:mb-1.5">
          <span>{poolBadge}</span>
          <span className="text-white/40">•</span>
          <span className="text-white">{poolTitle}</span>
          <span className="text-white/40">•</span>
          <span className="text-[#FFC94A] font-numbers">
            {playerCount} {playerCount === 1 ? 'Player' : 'Players'}
          </span>
        </div>

        {showGoMessage ? (
          <div
            key="go-message"
            data-testid="countdown-begin-message"
            className={`${
              reducedMotion ? '' : 'animate-bidding-begin'
            } space-y-2`}
          >
            <p className="font-game font-black text-xs sm:text-sm uppercase tracking-[0.28em] text-[#FFC94A]">
              ALL FRANCHISES LOCKED IN
            </p>
            <h2 className="font-display text-5xl xs:text-6xl sm:text-8xl landscape:text-5xl md:landscape:text-7xl uppercase text-[#B8F34A] leading-none drop-shadow-[0_0_32px_rgba(184,243,74,0.65)]">
              LET THE BIDDING BEGIN!
            </h2>
          </div>
        ) : (
          <div className="relative flex flex-col items-center justify-center">
            <p className="font-game font-black text-xs sm:text-sm uppercase tracking-[0.26em] text-white/75 mb-2 landscape:mb-1">
              AUCTION BEGINS IN
            </p>

            <div className="relative flex items-center justify-center">
              {!reducedMotion && (
                <div
                  key={`ring-${secondsLeft}`}
                  aria-hidden="true"
                  className="absolute w-44 h-44 sm:w-64 sm:h-64 landscape:w-36 landscape:h-36 md:landscape:w-52 md:landscape:h-52 rounded-full border-4 animate-countdown-ring"
                  style={{ borderColor: accentColor }}
                />
              )}

              <div
                key={`num-${secondsLeft}`}
                data-testid="countdown-number"
                className={`relative font-display font-black leading-none text-[7.5rem] xs:text-[9rem] sm:text-[12rem] landscape:text-[6.5rem] md:landscape:text-[9.5rem] tabular-nums ${
                  reducedMotion ? '' : 'animate-countdown-pop'
                }`}
                style={{
                  color: accentColor,
                  textShadow: `0 0 42px ${accentColor}88`,
                }}
              >
                {secondsLeft}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Broadcast Ticker */}
      <div className="relative z-20 max-w-4xl w-full mx-auto text-center px-2">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#071B35]/90 border border-white/15 text-[11px] font-game text-white/75">
          <span className="w-2 h-2 rounded-full bg-[#B8F34A]" />
          <span>
            {showGoMessage
              ? 'Loading first player onto the stage...'
              : 'Prepare your paddles — first player takes the block when countdown hits zero'}
          </span>
        </div>
      </div>
    </div>
  );
}
