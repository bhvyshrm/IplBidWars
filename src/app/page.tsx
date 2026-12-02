'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Gavel,
  HelpCircle,
  BookOpen,
  Users,
  Bot,
  ArrowRight,
  MessageSquarePlus,
} from 'lucide-react';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { GameLogo } from '@/components/game/GameLogo';
import {
  HowToPlayModal,
  GameRulesModal,
  SetupRoomModal,
} from '@/components/game/GameModals';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { FeedbackModal } from '@/components/common/FeedbackModal';
import { useAudio } from '@/context/AudioContext';
import { AudioControlPill } from '@/components/audio/AudioControlPill';

export default function HomePage() {
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const { playSound, playMusic, unlockAudio } = useAudio();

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

  const handlePlayNow = () => {
    unlockAudio();
    playSound('button-click');
    playSound('modal-open');
    playMusic('main-menu');
    setShowSetup(true);
  };

  const handleHover = () => {
    playSound('button-hover');
  };

  return (
    <div className="relative min-h-screen h-screen max-h-screen overflow-hidden flex flex-col justify-between bg-[#101C32] text-white select-none">
      {/* Stadium Environment Background */}
      <StadiumIllustration showCrowd={true} showPitch={true} />

      {/* Top Arcade Bar */}
      <header className="relative z-20 px-4 sm:px-8 py-3 sm:py-4 flex items-center justify-between border-b border-white/10 bg-[#071B35]/70 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <GameLogo size="sm" showTagline={false} />
          <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-full bg-[#B8F34A]/20 border border-[#B8F34A]/40 text-[#B8F34A] text-[10px] font-game font-bold tracking-wider uppercase">
            ARCADE EDITION 2026
          </span>
        </div>

        {/* Quick Top Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Audio Speaker & Settings Pill */}
          <AudioControlPill compact />

          <button
            onClick={handleOpenHowToPlay}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5"
            title="How to Play"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#35C5E8]" />
            <span className="hidden xs:inline">HOW TO PLAY</span>
          </button>

          <button
            onClick={handleOpenRules}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5"
            title="Game Rules"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#FFC94A]" />
            <span className="hidden xs:inline">GAME RULES</span>
          </button>

          <Link
            href="/sets"
            onClick={() => {
              playSound('button-click');
            }}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs hidden sm:flex items-center gap-1.5"
          >
            <span>PLAYER SETS</span>
          </Link>

          <Link
            href="/rooms"
            onClick={() => {
              unlockAudio();
              playSound('button-click');
            }}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-orange px-3.5 py-1.5 text-xs flex items-center gap-1.5 font-black shadow-none"
          >
            <Gavel className="w-3.5 h-3.5" />
            <span>ROOMS &amp; LOBBY</span>
          </Link>
        </div>
      </header>

      {/* Main Game Menu Center Stage (Fitted for single screen without scrolling) */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 text-center max-w-5xl mx-auto w-full my-auto">
        {/* Floating Cartoon Franchise Shields on Left & Right for Depth */}
        <div className="hidden lg:flex flex-col gap-3 absolute left-0 top-1/2 -translate-y-1/2 opacity-75 animate-float-bob">
          <div className="game-card p-2 border-white/20 shadow-lg">
            <FranchiseBadge shortName="RCB" primaryColor="#EC2028" secondaryColor="#2B2A29" size="md" />
          </div>
          <div className="game-card p-2 border-white/20 shadow-lg translate-x-4">
            <FranchiseBadge shortName="MI" primaryColor="#004B8D" secondaryColor="#FFD141" size="md" />
          </div>
          <div className="game-card p-2 border-white/20 shadow-lg">
            <FranchiseBadge shortName="CSK" primaryColor="#F9CD05" secondaryColor="#1D418C" textColor="#0F172A" size="md" />
          </div>
        </div>

        <div className="hidden lg:flex flex-col gap-3 absolute right-0 top-1/2 -translate-y-1/2 opacity-75 animate-float-bob" style={{ animationDelay: '1.2s' }}>
          <div className="game-card p-2 border-white/20 shadow-lg">
            <FranchiseBadge shortName="KKR" primaryColor="#3A225D" secondaryColor="#F7D54E" size="md" />
          </div>
          <div className="game-card p-2 border-white/20 shadow-lg -translate-x-4">
            <FranchiseBadge shortName="DC" primaryColor="#2561AE" secondaryColor="#D71921" size="md" />
          </div>
          <div className="game-card p-2 border-white/20 shadow-lg">
            <FranchiseBadge shortName="SRH" primaryColor="#EE7429" secondaryColor="#221F21" size="md" />
          </div>
        </div>

        {/* Center Logo & Heading Cluster */}
        <div className="mb-2 sm:mb-3">
          <GameLogo size="lg" showTagline={false} />
        </div>

        {/* Main Title Heading */}
        <h1 className="font-display text-4xl sm:text-6xl md:text-7xl lg:text-8xl tracking-tight text-white uppercase leading-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)] mb-1 sm:mb-2">
          BUILD YOUR <span className="text-[#B8F34A] drop-shadow-[0_0_20px_rgba(184,243,74,0.6)]">DREAM XI!</span>
        </h1>

        {/* Supporting Line */}
        <h2 className="font-game font-black text-sm sm:text-lg md:text-xl text-[#35C5E8] tracking-widest uppercase mb-2 sm:mb-3 drop-shadow-md">
          THE ULTIMATE CRICKET AUCTION BATTLE.
        </h2>

        {/* Short Description */}
        <p className="text-xs sm:text-sm md:text-base text-white/80 max-w-xl mx-auto leading-relaxed mb-6 sm:mb-8 font-medium">
          Unofficial cricket auction simulator. Pick a franchise, battle friends online or challenge AI rivals with fictional franchise strategies, and build your champion squad!
        </p>

        {/* Main Game Mode Selection: Play With Friends vs Play Against Computer */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full max-w-2xl">
          <button
            type="button"
            onClick={handlePlayNow}
            onMouseEnter={handleHover}
            data-testid="play-with-friends-btn"
            className="arcade-btn arcade-btn-green w-full py-4 sm:py-5 px-5 text-base sm:text-lg flex items-center justify-center gap-2.5 tracking-wider group shadow-[0_8px_0_#5E9911,0_16px_35px_rgba(184,243,74,0.45)] cursor-pointer"
          >
            <Users className="w-5 h-5 text-[#071B35] group-hover:scale-110 transition-transform shrink-0" />
            <span>PLAY WITH FRIENDS</span>
            <ArrowRight className="w-5 h-5 text-[#071B35] group-hover:translate-x-1 transition-transform shrink-0" />
          </button>

          <Link
            href="/single-player"
            onClick={() => {
              unlockAudio();
              playSound('button-click');
              playMusic('main-menu');
            }}
            onMouseEnter={handleHover}
            data-testid="play-against-computer-btn"
            className="arcade-btn arcade-btn-orange w-full py-4 sm:py-5 px-5 text-base sm:text-lg flex items-center justify-center gap-2.5 tracking-wider group shadow-[0_8px_0_#B45309,0_16px_35px_rgba(255,129,56,0.4)]"
          >
            <Bot className="w-5 h-5 text-[#071B35] group-hover:scale-110 transition-transform shrink-0" />
            <span>PLAY AGAINST COMPUTER</span>
            <ArrowRight className="w-5 h-5 text-[#071B35] group-hover:translate-x-1 transition-transform shrink-0" />
          </Link>
        </div>

        {/* Secondary Compact Navigation Buttons */}
        <div className="flex items-center justify-center gap-3 mt-4 sm:mt-5">
          <button
            onClick={handleOpenHowToPlay}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-dark px-4 py-2 text-xs sm:text-sm flex items-center gap-2"
          >
            <HelpCircle className="w-4 h-4 text-[#35C5E8]" />
            <span>HOW TO PLAY</span>
          </button>

          <button
            onClick={handleOpenRules}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-dark px-4 py-2 text-xs sm:text-sm flex items-center gap-2"
          >
            <BookOpen className="w-4 h-4 text-[#FFC94A]" />
            <span>GAME RULES</span>
          </button>
        </div>

        {/* Compact Quick Feature Badges */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mt-6 sm:mt-8 max-w-lg w-full">
          <div className="bg-[#071B35]/80 border border-white/15 rounded-xl p-2 sm:p-2.5 text-center">
            <span className="font-numbers font-black text-xs sm:text-sm text-[#B8F34A] block">10 TEAMS</span>
            <span className="text-[10px] text-white/60 uppercase font-game">Fictional AI Modes</span>
          </div>
          <div className="bg-[#071B35]/80 border border-white/15 rounded-xl p-2 sm:p-2.5 text-center">
            <span className="font-numbers font-black text-xs sm:text-sm text-[#FFC94A] block">₹100 CR</span>
            <span className="text-[10px] text-white/60 uppercase font-game">Virtual Purse</span>
          </div>
          <div className="bg-[#071B35]/80 border border-white/15 rounded-xl p-2 sm:p-2.5 text-center">
            <span className="font-numbers font-black text-xs sm:text-sm text-[#35C5E8] block">300 PLAYERS</span>
            <span className="text-[10px] text-white/60 uppercase font-game">Sets A–P &amp; Set O</span>
          </div>
        </div>
      </main>

      {/* Bottom Compact Footer Ticker */}
      <footer className="relative z-20 px-4 py-2 bg-[#050D18]/90 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/60 font-game">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-pulse shrink-0" />
          <span className="text-[#B8F34A] font-bold shrink-0">READY TO BID</span>
          <span className="hidden md:inline text-white/45 truncate">
            • Independent Unofficial Simulation (Not affiliated with IPL or BCCI)
          </span>
        </div>
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setShowFeedback(true)}
            className="hover:text-[#35C5E8] transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <MessageSquarePlus className="w-3 h-3" />
            <span>Feedback</span>
          </button>
          <span className="text-white/30">|</span>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="hover:text-white transition-colors underline decoration-white/20 cursor-pointer"
          >
            Auction Rules
          </button>
          <span className="text-white/30">|</span>
          <span className="text-[#FFC94A]">IPL Bid Wars © 2026</span>
        </div>
      </footer>

      {/* Modals */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        onClose={() => setShowHowToPlay(false)}
        onOpenPlayNow={() => setShowSetup(true)}
      />
      <GameRulesModal
        isOpen={showRules}
        onClose={() => setShowRules(false)}
      />
      <SetupRoomModal
        isOpen={showSetup}
        onClose={() => setShowSetup(false)}
      />
      <FeedbackModal
        isOpen={showFeedback}
        onClose={() => setShowFeedback(false)}
      />
    </div>
  );
}
