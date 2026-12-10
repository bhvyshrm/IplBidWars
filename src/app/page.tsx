'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Bot,
  ChevronRight,
  Gavel,
  HelpCircle,
  MessageSquarePlus,
  Play,
  Settings,
  Shield,
  Sliders,
  User,
  Users,
} from 'lucide-react';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { HeroAuctionIllustration } from '@/components/game/HeroAuctionIllustration';
import { GameLogo } from '@/components/game/GameLogo';
import {
  GameRulesModal,
  HowToPlayModal,
  SetupRoomModal,
} from '@/components/game/GameModals';
import { FranchiseGuideModal } from '@/components/game/FranchiseGuideModal';
import { ProfileSettingsModal } from '@/components/game/ProfileSettingsModal';
import { FeedbackModal } from '@/components/common/FeedbackModal';
import { AudioControlPill } from '@/components/audio/AudioControlPill';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { useAudio } from '@/context/AudioContext';

export default function HomePage() {
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [showPlayChooser, setShowPlayChooser] = useState(false);
  const [showFranchiseGuide, setShowFranchiseGuide] = useState(false);
  const [showProfileSettings, setShowProfileSettings] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const { playSound, playMusic, unlockAudio, setIsSettingsOpen } = useAudio();

  const handlePlayNow = () => {
    unlockAudio();
    playSound('button-click');
    playSound('modal-open');
    playMusic('main-menu');
    setShowPlayChooser(true);
  };

  const handleOpenFriendsSetup = () => {
    unlockAudio();
    playSound('button-click');
    playSound('modal-open');
    playMusic('main-menu');
    setShowPlayChooser(false);
    setShowSetup(true);
  };

  const handleOpenHowToPlay = () => {
    playSound('button-click');
    playSound('modal-open');
    setShowHowToPlay(true);
  };

  const handleOpenRules = () => {
    playSound('button-click');
    playSound('modal-open');
    setShowRules(true);
  };

  const handleOpenFranchiseGuide = () => {
    playSound('button-click');
    playSound('modal-open');
    setShowFranchiseGuide(true);
  };

  const handleOpenProfile = () => {
    playSound('button-click');
    playSound('modal-open');
    setShowProfileSettings(true);
  };

  return (
    <div className="relative min-h-[100dvh] flex flex-col justify-between bg-[#0B172B] text-white select-none overflow-x-hidden">
      {/* Stadium Background */}
      <StadiumIllustration showCrowd={true} showPitch={true} />

      {/* ===================================================== */}
      {/* TOP NAVIGATION (Adaptive Mobile Portrait & Desktop)   */}
      {/* ===================================================== */}
      <header className="relative z-20 pt-[max(0.5rem,env(safe-area-inset-top))] px-3.5 sm:px-6 lg:px-8 pb-2.5 border-b border-white/10 bg-[#071B35]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          {/* Left: Compact Logo */}
          <Link
            href="/"
            onClick={() => playSound('button-click')}
            className="flex items-center gap-2 min-w-0"
          >
            <GameLogo size="sm" showTagline={false} />
          </Link>

          {/* Desktop Center/Right Nav Links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleOpenHowToPlay}
              className="arcade-btn arcade-btn-dark px-3.5 py-2 text-xs flex items-center gap-1.5"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#35C5E8]" />
              <span>How to Play</span>
            </button>

            <button
              type="button"
              onClick={handleOpenRules}
              className="arcade-btn arcade-btn-dark px-3.5 py-2 text-xs flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#FFC94A]" />
              <span>Auction Rules</span>
            </button>

            <button
              type="button"
              onClick={handleOpenFranchiseGuide}
              className="arcade-btn arcade-btn-dark px-3.5 py-2 text-xs flex items-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5 text-[#B8F34A]" />
              <span>Franchise Guide</span>
            </button>
          </nav>

          {/* Right Controls: Sound Toggle + Profile/Settings */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden">
              <AudioControlPill compact hideSettingsButton />
            </div>
            <div className="hidden lg:block">
              <AudioControlPill compact />
            </div>
            <button
              type="button"
              onClick={handleOpenProfile}
              className="w-9 h-9 lg:w-auto lg:px-3.5 rounded-xl bg-[#10223E] border border-white/20 hover:border-[#35C5E8] flex items-center justify-center gap-1.5 text-white/85 hover:text-white transition-colors cursor-pointer"
              aria-label="Profile and Settings"
              title="Profile & Settings"
            >
              <User className="w-4 h-4 text-[#FFC94A]" />
              <span className="hidden lg:inline font-game font-bold text-xs uppercase tracking-wider">
                Profile
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ===================================================== */}
      {/* MOBILE & TABLET PORTRAIT HOME (< lg)                  */}
      {/* ===================================================== */}
      <main className="lg:hidden relative z-10 flex-1 w-full max-w-xl md:max-w-2xl mx-auto px-3.5 xs:px-4 py-4 flex flex-col justify-between gap-4">
        {/* Hero Block */}
        <section
          aria-label="Game Hero"
          className="text-center flex flex-col items-center pt-1"
        >
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#071B35]/90 border border-[#B8F34A]/50 mb-2">
            <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-pulse" />
            <span className="font-game font-black text-[10px] xs:text-[11px] tracking-[0.18em] text-[#B8F34A] uppercase">
              BUILD. BID. DOMINATE.
            </span>
          </div>

          <h1 className="font-display text-5xl xs:text-6xl md:text-7xl text-white uppercase tracking-tight leading-[0.92] drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
            IPL BID <span className="text-[#B8F34A]">WARS</span>
          </h1>

          <p className="text-xs sm:text-sm text-white/80 font-medium mt-1.5 max-w-xs sm:max-w-md">
            Build your dream squad through strategic bidding.
          </p>

          <div className="my-2 w-full">
            <HeroAuctionIllustration compact />
          </div>

          {/* Primary Full-Width PLAY NOW CTA */}
          <button
            type="button"
            onClick={handlePlayNow}
            data-testid="mobile-play-now-btn"
            className="arcade-btn arcade-btn-green w-full min-h-[52px] py-3.5 px-6 text-base xs:text-lg tracking-wider flex items-center justify-center gap-2.5 shadow-[0_6px_0_#5E9911,0_14px_28px_rgba(184,243,74,0.35)]"
          >
            <Play className="w-5 h-5 fill-[#071B35] text-[#071B35]" />
            <span>PLAY NOW</span>
          </button>
        </section>

        {/* Two Vertically Stacked Game Modes (2-col on md tablet) */}
        <section aria-label="Game Modes" className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3.5">
          <Link
            href="/single-player"
            onClick={() => {
              unlockAudio();
              playSound('button-click');
              playMusic('main-menu');
            }}
            data-testid="play-against-computer-btn"
            className="game-card-elevated group flex items-center justify-between gap-2.5 p-3.5 rounded-2xl border-2 border-[#FF8138]/55 hover:border-[#FF8138] active:scale-[0.99] transition-all min-h-[72px]"
          >
            <div className="flex items-center gap-2.5 xs:gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#FF8138]/18 border border-[#FF8138]/50 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 xs:w-6 xs:h-6 text-[#FF8138]" />
              </div>
              <div className="min-w-0 text-left">
                <h2 className="font-game font-black text-xs xs:text-sm uppercase tracking-wide text-white leading-tight">
                  PLAY AGAINST COMPUTER
                </h2>
                <p className="text-[11px] xs:text-xs text-white/70 mt-0.5 leading-snug">
                  Build your squad against AI franchises.
                </p>
              </div>
            </div>
            <span className="shrink-0 inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-[#FF8138] text-[#071B35] font-game font-black text-[11px] uppercase">
              <span>START</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          <button
            type="button"
            onClick={handleOpenFriendsSetup}
            data-testid="play-with-friends-btn"
            className="game-card-elevated w-full group flex items-center justify-between gap-2.5 p-3.5 rounded-2xl border-2 border-[#35C5E8]/55 hover:border-[#35C5E8] active:scale-[0.99] transition-all min-h-[72px] cursor-pointer text-left"
          >
            <div className="flex items-center gap-2.5 xs:gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#35C5E8]/18 border border-[#35C5E8]/50 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 xs:w-6 xs:h-6 text-[#35C5E8]" />
              </div>
              <div className="min-w-0">
                <h2 className="font-game font-black text-xs xs:text-sm uppercase tracking-wide text-white leading-tight">
                  PLAY WITH FRIENDS
                </h2>
                <p className="text-[11px] xs:text-xs text-white/70 mt-0.5 leading-snug">
                  Create or join a private auction.
                </p>
              </div>
            </div>
            <span className="shrink-0 inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-[#35C5E8] text-[#071B35] font-game font-black text-[11px] uppercase">
              <span>START</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </section>

        {/* Secondary Compact Options */}
        <section aria-label="Additional Options" className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleOpenRules}
            className="p-2.5 rounded-xl bg-[#071B35]/90 border border-white/15 hover:border-[#FFC94A]/60 flex flex-col items-center justify-center gap-1 text-center min-h-[56px] cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#FFC94A]" />
            <span className="font-game font-bold text-[10px] xs:text-[11px] text-white/90 leading-tight">
              Rules &amp; Guide
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenFranchiseGuide}
            className="p-2.5 rounded-xl bg-[#071B35]/90 border border-white/15 hover:border-[#B8F34A]/60 flex flex-col items-center justify-center gap-1 text-center min-h-[56px] cursor-pointer"
          >
            <Shield className="w-4 h-4 text-[#B8F34A]" />
            <span className="font-game font-bold text-[10px] xs:text-[11px] text-white/90 leading-tight">
              Franchise Guide
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenProfile}
            className="p-2.5 rounded-xl bg-[#071B35]/90 border border-white/15 hover:border-[#35C5E8]/60 flex flex-col items-center justify-center gap-1 text-center min-h-[56px] cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[#35C5E8]" />
            <span className="font-game font-bold text-[10px] xs:text-[11px] text-white/90 leading-tight">
              Settings
            </span>
          </button>
        </section>
      </main>

      {/* ===================================================== */}
      {/* DESKTOP HOME LAYOUT (lg+)                             */}
      {/* ===================================================== */}
      <main className="hidden lg:flex relative z-10 flex-1 w-full max-w-6xl mx-auto px-8 py-8 flex-col justify-center gap-7">
        {/* Structured Main Hero: Left Copy + CTA, Right Original Illustration */}
        <section
          aria-label="Desktop Hero"
          className="grid grid-cols-12 gap-8 items-center"
        >
          <div className="col-span-7 space-y-4 text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#071B35]/90 border border-[#B8F34A]/50">
              <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-pulse" />
              <span className="font-game font-black text-xs tracking-[0.22em] text-[#B8F34A] uppercase">
                BUILD. BID. DOMINATE.
              </span>
            </div>

            <h1 className="font-display text-7xl xl:text-8xl text-white uppercase tracking-tight leading-[0.9] drop-shadow-[0_6px_16px_rgba(0,0,0,0.85)]">
              IPL BID <span className="text-[#B8F34A]">WARS</span>
            </h1>

            <p className="text-base xl:text-lg text-white/80 max-w-lg font-medium leading-relaxed">
              Build your dream squad through strategic bidding. Manage a ₹100 Cr purse, outwit rival franchises, and dominate the hammer.
            </p>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handlePlayNow}
                data-testid="desktop-play-now-btn"
                className="arcade-btn arcade-btn-green px-8 py-4 text-lg tracking-wider flex items-center gap-2.5 shadow-[0_7px_0_#5E9911,0_16px_32px_rgba(184,243,74,0.4)]"
              >
                <Play className="w-5 h-5 fill-[#071B35] text-[#071B35]" />
                <span>PLAY NOW</span>
                <ArrowRight className="w-5 h-5 text-[#071B35]" />
              </button>

              <Link
                href="/auction/demo"
                onClick={() => {
                  unlockAudio();
                  playSound('button-click');
                }}
                className="arcade-btn arcade-btn-dark px-5 py-4 text-sm text-[#35C5E8] border-[#35C5E8]/40 hover:border-[#35C5E8]"
              >
                SOLO PRACTICE DEMO
              </Link>
            </div>
          </div>

          <div className="col-span-5 flex items-center justify-center">
            <HeroAuctionIllustration />
          </div>
        </section>

        {/* Game Mode Section: Two Distinct Cards */}
        <section
          aria-label="Game Mode Selection"
          className="grid grid-cols-2 gap-5"
        >
          {/* A. PLAY AGAINST COMPUTER */}
          <div className="game-card-elevated p-6 border-2 border-[#FF8138]/55 flex flex-col justify-between gap-4 hover:border-[#FF8138] transition-colors">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#FF8138]/18 border border-[#FF8138]/50 flex items-center justify-center shrink-0">
                  <Bot className="w-6 h-6 text-[#FF8138]" />
                </div>
                <div>
                  <span className="text-[10px] font-game font-black uppercase tracking-widest text-[#FF8138]">
                    SINGLE-PLAYER ARENA
                  </span>
                  <h2 className="font-display text-3xl text-white uppercase tracking-wide leading-none mt-0.5">
                    PLAY AGAINST COMPUTER
                  </h2>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#071B35] border border-white/15 font-numbers font-bold text-xs text-[#FFC94A]">
                1 / 3 / 5 / 9 AI
              </span>
            </div>

            <p className="text-sm text-white/75 leading-relaxed">
              Choose your franchise, pick 1 to 9 AI opponents, select Easy, Medium, or Hard intelligence, and battle across all 300 players.
            </p>

            <Link
              href="/single-player"
              onClick={() => {
                unlockAudio();
                playSound('button-click');
                playMusic('main-menu');
              }}
              data-testid="desktop-play-computer-btn"
              className="arcade-btn arcade-btn-orange w-full py-3.5 px-5 text-sm flex items-center justify-center gap-2"
            >
              <span>CONTINUE TO SOLO SETUP</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* B. PLAY WITH FRIENDS */}
          <div className="game-card-elevated p-6 border-2 border-[#35C5E8]/55 flex flex-col justify-between gap-4 hover:border-[#35C5E8] transition-colors">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#35C5E8]/18 border border-[#35C5E8]/50 flex items-center justify-center shrink-0">
                  <Users className="w-6 h-6 text-[#35C5E8]" />
                </div>
                <div>
                  <span className="text-[10px] font-game font-black uppercase tracking-widest text-[#35C5E8]">
                    LIVE MULTIPLAYER ROOMS
                  </span>
                  <h2 className="font-display text-3xl text-white uppercase tracking-wide leading-none mt-0.5">
                    PLAY WITH FRIENDS
                  </h2>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#071B35] border border-white/15 font-numbers font-bold text-xs text-[#B8F34A]">
                2–10 PLAYERS
              </span>
            </div>

            <p className="text-sm text-white/75 leading-relaxed">
              Create a private auction room or join an existing match with a room code. Compete live in real time with synced timers.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleOpenFriendsSetup}
                data-testid="desktop-create-room-btn"
                className="arcade-btn arcade-btn-blue py-3.5 px-4 text-sm flex items-center justify-center gap-2"
              >
                <Gavel className="w-4 h-4" />
                <span>CREATE ROOM</span>
              </button>
              <Link
                href="/rooms?tab=join"
                onClick={() => {
                  unlockAudio();
                  playSound('button-click');
                }}
                data-testid="desktop-join-room-btn"
                className="arcade-btn arcade-btn-dark py-3.5 px-4 text-sm flex items-center justify-center gap-2 border-[#35C5E8]/45 text-[#35C5E8]"
              >
                <span>JOIN WITH CODE</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Additional Options Bar */}
        <section
          aria-label="Additional Options"
          className="flex flex-wrap items-center justify-center gap-3 pt-1"
        >
          <button
            type="button"
            onClick={handleOpenHowToPlay}
            className="px-4 py-2 rounded-xl bg-[#071B35]/90 border border-white/15 hover:border-[#35C5E8] text-xs font-game font-bold text-white/85 flex items-center gap-2 cursor-pointer transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#35C5E8]" />
            <span>How to Play</span>
          </button>

          <button
            type="button"
            onClick={handleOpenRules}
            className="px-4 py-2 rounded-xl bg-[#071B35]/90 border border-white/15 hover:border-[#FFC94A] text-xs font-game font-bold text-white/85 flex items-center gap-2 cursor-pointer transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#FFC94A]" />
            <span>Auction Rules</span>
          </button>

          <button
            type="button"
            onClick={handleOpenFranchiseGuide}
            className="px-4 py-2 rounded-xl bg-[#071B35]/90 border border-white/15 hover:border-[#B8F34A] text-xs font-game font-bold text-white/85 flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Shield className="w-3.5 h-3.5 text-[#B8F34A]" />
            <span>Franchise Guide</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSound('modal-open');
              setIsSettingsOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#071B35]/90 border border-white/15 hover:border-[#35C5E8] text-xs font-game font-bold text-white/85 flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Sliders className="w-3.5 h-3.5 text-[#35C5E8]" />
            <span>Sound Settings</span>
          </button>
        </section>
      </main>

      {/* Compact Footer */}
      <footer className="relative z-20 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-[#050D18]/90 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/60 font-game">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#B8F34A] shrink-0" />
          <span className="text-white/75 truncate">
            Unofficial Cricket Auction Simulation
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/sets"
            onClick={() => playSound('button-click')}
            className="hover:text-[#35C5E8] transition-colors"
          >
            Player Sets
          </Link>
          <span className="text-white/30">•</span>
          <button
            type="button"
            onClick={() => setShowFeedback(true)}
            className="hover:text-[#35C5E8] transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <MessageSquarePlus className="w-3 h-3" />
            <span>Feedback</span>
          </button>
        </div>
      </footer>

      {/* Play Now Quick Mode Chooser Sheet */}
      <BottomSheet
        isOpen={showPlayChooser}
        onClose={() => setShowPlayChooser(false)}
        title="CHOOSE YOUR MODE"
        subtitle="Select how you want to start your cricket auction"
        accentColor="#B8F34A"
        maxWidthClass="sm:max-w-lg"
      >
        <div className="space-y-3">
          <Link
            href="/single-player"
            onClick={() => {
              playSound('button-click');
              setShowPlayChooser(false);
            }}
            className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#0B1E38] border-2 border-[#FF8138]/60 hover:border-[#FF8138] transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#FF8138]/20 border border-[#FF8138]/50 flex items-center justify-center shrink-0">
                <Bot className="w-6 h-6 text-[#FF8138]" />
              </div>
              <div>
                <h3 className="font-game font-black text-sm text-white uppercase">
                  Play Against Computer
                </h3>
                <p className="text-xs text-white/70 mt-0.5">
                  Pick franchise, 1–9 AI rivals &amp; difficulty
                </p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-[#FF8138] shrink-0" />
          </Link>

          <button
            type="button"
            onClick={handleOpenFriendsSetup}
            className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#0B1E38] border-2 border-[#35C5E8]/60 hover:border-[#35C5E8] transition-all text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#35C5E8]/20 border border-[#35C5E8]/50 flex items-center justify-center shrink-0">
                <Users className="w-6 h-6 text-[#35C5E8]" />
              </div>
              <div>
                <h3 className="font-game font-black text-sm text-white uppercase">
                  Play With Friends
                </h3>
                <p className="text-xs text-white/70 mt-0.5">
                  Create private room or join with room code
                </p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-[#35C5E8] shrink-0" />
          </button>

          <Link
            href="/auction/demo"
            onClick={() => {
              playSound('button-click');
              setShowPlayChooser(false);
            }}
            className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#0B1E38]/70 border border-white/15 hover:border-[#B8F34A]/50 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B8F34A]/15 border border-[#B8F34A]/40 flex items-center justify-center shrink-0">
                <Gavel className="w-4 h-4 text-[#B8F34A]" />
              </div>
              <div>
                <h3 className="font-game font-bold text-xs text-white uppercase">
                  Quick Interactive Demo
                </h3>
                <p className="text-[11px] text-white/60">
                  Practice bidding mechanics solo
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#B8F34A] shrink-0" />
          </Link>
        </div>
      </BottomSheet>

      {/* Existing & New Modals */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        onClose={() => setShowHowToPlay(false)}
        onOpenPlayNow={() => setShowPlayChooser(true)}
      />
      <GameRulesModal
        isOpen={showRules}
        onClose={() => setShowRules(false)}
      />
      <SetupRoomModal
        isOpen={showSetup}
        onClose={() => setShowSetup(false)}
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
