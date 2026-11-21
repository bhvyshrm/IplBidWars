'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Gavel,
  Shield,
  Users,
  Trophy,
  ArrowRight,
  Sparkles,
  Coins,
  Flame,
  Award,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { StartPlayingModal } from '@/components/common/StartPlayingModal';
import { AuctionAtmosphereCard } from '@/components/home/AuctionAtmosphereCard';

export default function HomePage() {
  const [playModalOpen, setPlayModalOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col stadium-bg text-slate-100 selection:bg-[#F5BD47] selection:text-black">
      {/* 1. NAVIGATION BAR */}
      <TopNavigation onStartPlaying={() => setPlayModalOpen(true)} />

      <main className="flex-1">
        {/* 2. HERO SECTION */}
        <section className="relative px-4 sm:px-6 pt-10 pb-16 sm:pt-16 sm:pb-20 max-w-7xl mx-auto overflow-hidden">
          {/* Background Stadium Glow & Ambience */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[400px] bg-[#E5A93C]/10 blur-[140px] rounded-full pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Headings, Copy & CTAs */}
            <div className="lg:col-span-7 text-center lg:text-left">
              {/* Product Concept Tagline Pill */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#111722] border border-[#E5A93C]/30 shadow-inner mb-5">
                <span className="w-2 h-2 rounded-full bg-[#F5BD47] animate-pulse" />
                <span className="text-xs font-mono font-bold tracking-widest text-[#F5BD47] uppercase">
                  BUILD. BID. DOMINATE.
                </span>
              </div>

              {/* Main Heading */}
              <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight text-white uppercase leading-[1.06] mb-3">
                BUILD YOUR DREAM XI.
              </h1>

              {/* Secondary Heading */}
              <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-[#F5BD47] uppercase tracking-wide mb-5">
                WIN THE AUCTION. RULE THE GAME.
              </h2>

              {/* Exact Description from Spec */}
              <p className="text-sm sm:text-base md:text-lg text-slate-300 max-w-2xl mx-auto lg:mx-0 leading-relaxed mb-8">
                Step into the ultimate cricket auction experience. Pick your franchise, compete with friends, bid for your favourite players, and build a championship-winning squad.
              </p>

              {/* Primary & Secondary CTAs */}
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 mb-10">
                <Button
                  size="lg"
                  variant="primary"
                  onClick={() => setPlayModalOpen(true)}
                  leftIcon={<Gavel className="w-5 h-5 text-black" />}
                  className="w-full sm:w-auto uppercase tracking-wider"
                >
                  START PLAYING
                </Button>

                <Link href="#how-to-play" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    variant="outline"
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                    className="w-full uppercase tracking-wider"
                  >
                    HOW TO PLAY
                  </Button>
                </Link>
              </div>

              {/* Highlight Pillars */}
              <div className="grid grid-cols-3 gap-3 pt-6 border-t border-[#1E2838] max-w-lg mx-auto lg:mx-0 text-left">
                <div className="bg-[#0B0F17]/80 border border-[#1E2838] rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[#F5BD47] text-xs font-mono font-bold uppercase mb-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>LOBBIES</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Host private rooms with friends.
                  </p>
                </div>

                <div className="bg-[#0B0F17]/80 border border-[#1E2838] rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[#F5BD47] text-xs font-mono font-bold uppercase mb-1">
                    <Coins className="w-3.5 h-3.5" />
                    <span>PURSE</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Manage 100 Crore virtual purse.
                  </p>
                </div>

                <div className="bg-[#0B0F17]/80 border border-[#1E2838] rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[#F5BD47] text-xs font-mono font-bold uppercase mb-1">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>CHAMPIONS</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Draft 18-25 player squads.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column: Hero Visual Asset (Dramatic Cricket Championship Trophy) */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-md rounded-2xl overflow-hidden border border-[#E5A93C]/40 bg-[#0B0F17] shadow-[0_20px_60px_rgba(0,0,0,0.9)] group">
                {/* Visual Image container with 4:5 ratio */}
                <div className="relative aspect-[4/5] w-full">
                  <Image
                    src="/images/trophy-hero.jpg"
                    alt="Championship Cricket Trophy under golden stadium lights"
                    fill
                    priority
                    className="object-cover object-center group-hover:scale-[1.02] transition-transform duration-500"
                    sizes="(max-width: 1024px) 100vw, 450px"
                  />
                  {/* Subtle Dark Vignette & Gold Rim Glow */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07090E] via-transparent to-transparent opacity-90" />
                  <div className="absolute inset-0 bg-radial-gradient from-transparent to-[#07090E]/60 pointer-events-none" />
                </div>

                {/* Floating Trophy Caption & Badge */}
                <div className="absolute bottom-4 left-4 right-4 bg-[#0B0F17]/90 backdrop-blur-md border border-[#E5A93C]/40 rounded-xl p-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#E5A93C]/15 border border-[#E5A93C]/40 flex items-center justify-center text-[#F5BD47]">
                      <Trophy className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">
                        THE CHAMPIONSHIP GLORY
                      </span>
                      <h4 className="text-xs sm:text-sm font-black uppercase text-white tracking-tight">
                        THE ULTIMATE CRICKET AUCTION
                      </h4>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-[#F5BD47] bg-[#E5A93C]/10 border border-[#E5A93C]/30 px-2 py-0.5 rounded">
                    WARS 2026
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. ABOUT THE GAME */}
        <section id="about" className="px-4 sm:px-6 py-16 sm:py-20 max-w-7xl mx-auto border-t border-[#1E2838]">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111722] border border-[#1E2838] text-[11px] font-mono font-bold text-[#F5BD47] uppercase mb-3">
              <Shield className="w-3.5 h-3.5" />
              <span>THE GAME EXPERIENCE</span>
            </div>
            {/* Section Heading */}
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-white uppercase tracking-tight mb-4">
              WHAT IS IPL BID WARS?
            </h2>
            {/* Short Description */}
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              IPL Bid Wars brings the excitement of a cricket player auction to your screen. Create a private room with friends, select your franchise, and compete in a strategic bidding battle to build the strongest squad.
            </p>
          </div>

          {/* Three Feature Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1: PICK YOUR FRANCHISE */}
            <div className="rounded-2xl bg-[#0B0F17] border border-[#1E2838] hover:border-[#E5A93C]/50 p-6 sm:p-7 transition-all duration-200 group flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-[#E5A93C]/10 border border-[#E5A93C]/30 flex items-center justify-center text-[#F5BD47] mb-5 group-hover:scale-105 transition-transform">
                  <Shield className="w-6 h-6" />
                </div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#E5A93C] mb-1">
                  STRATEGIC ROSTERING
                </div>
                <h3 className="text-xl font-black text-white uppercase tracking-tight mb-2.5">
                  1. PICK YOUR FRANCHISE
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Choose your favourite available franchise and manage its virtual purse.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#1E2838] flex items-center justify-between text-xs font-mono text-slate-400">
                <span>Allocated Purse:</span>
                <span className="font-bold text-white">₹100.00 Cr</span>
              </div>
            </div>

            {/* Card 2: BID AGAINST FRIENDS */}
            <div className="rounded-2xl bg-[#0B0F17] border border-[#1E2838] hover:border-[#E5A93C]/50 p-6 sm:p-7 transition-all duration-200 group flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-5 group-hover:scale-105 transition-transform">
                  <Gavel className="w-6 h-6" />
                </div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400 mb-1">
                  TACTICAL BIDDING
                </div>
                <h3 className="text-xl font-black text-white uppercase tracking-tight mb-2.5">
                  2. BID AGAINST FRIENDS
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Compete in a live auction, raise bids, and win players.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#1E2838] flex items-center justify-between text-xs font-mono text-slate-400">
                <span>Hammer Clock:</span>
                <span className="font-bold text-amber-400">15s Tension</span>
              </div>
            </div>

            {/* Card 3: BUILD YOUR DREAM SQUAD */}
            <div className="rounded-2xl bg-[#0B0F17] border border-[#1E2838] hover:border-[#E5A93C]/50 p-6 sm:p-7 transition-all duration-200 group flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-[#E5A93C]/10 border border-[#E5A93C]/30 flex items-center justify-center text-[#F5BD47] mb-5 group-hover:scale-105 transition-transform">
                  <Trophy className="w-6 h-6" />
                </div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#E5A93C] mb-1">
                  CHAMPIONSHIP SQUAD
                </div>
                <h3 className="text-xl font-black text-white uppercase tracking-tight mb-2.5">
                  3. BUILD YOUR DREAM SQUAD
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Manage your spending and assemble a powerful cricket team.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#1E2838] flex items-center justify-between text-xs font-mono text-slate-400">
                <span>Squad Balance:</span>
                <span className="font-bold text-white">18–25 Players</span>
              </div>
            </div>
          </div>
        </section>

        {/* 4. HOW TO PLAY */}
        <section id="how-to-play" className="px-4 sm:px-6 py-16 sm:py-20 max-w-7xl mx-auto border-t border-[#1E2838]">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111722] border border-[#1E2838] text-[11px] font-mono font-bold text-[#F5BD47] uppercase mb-3">
              <Award className="w-3.5 h-3.5" />
              <span>THE ROAD TO VICTORY</span>
            </div>
            {/* Heading */}
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-white uppercase tracking-tight">
              FOUR STEPS. ONE CHAMPION.
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-2">
              From room lobby to dropping the gavel, master the art of franchise auction warfare.
            </p>
          </div>

          {/* Connected Steps Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 relative">
            {/* Step 1 */}
            <div className="relative rounded-2xl bg-[#0B0F17] border border-[#1E2838] hover:border-[#E5A93C]/60 p-6 transition-all group">
              <div className="flex items-center justify-between mb-4">
                <span className="text-3xl sm:text-4xl font-mono font-black text-slate-700 group-hover:text-[#F5BD47] transition-colors">
                  01
                </span>
                <span className="w-2 h-2 rounded-full bg-[#E5A93C]" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-white uppercase mb-2">
                CREATE OR JOIN
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Create a private room or enter a room code shared by your friend.
              </p>
            </div>

            {/* Step 2 */}
            <div className="relative rounded-2xl bg-[#0B0F17] border border-[#1E2838] hover:border-[#E5A93C]/60 p-6 transition-all group">
              <div className="flex items-center justify-between mb-4">
                <span className="text-3xl sm:text-4xl font-mono font-black text-slate-700 group-hover:text-[#F5BD47] transition-colors">
                  02
                </span>
                <span className="w-2 h-2 rounded-full bg-[#E5A93C]" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-white uppercase mb-2">
                CHOOSE YOUR TEAM
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Select an available franchise for the auction.
              </p>
            </div>

            {/* Step 3 */}
            <div className="relative rounded-2xl bg-[#0B0F17] border border-[#1E2838] hover:border-[#E5A93C]/60 p-6 transition-all group">
              <div className="flex items-center justify-between mb-4">
                <span className="text-3xl sm:text-4xl font-mono font-black text-slate-700 group-hover:text-[#F5BD47] transition-colors">
                  03
                </span>
                <span className="w-2 h-2 rounded-full bg-[#E5A93C]" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-white uppercase mb-2">
                ENTER THE AUCTION
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Bid against other players and compete for cricket players.
              </p>
            </div>

            {/* Step 4 */}
            <div className="relative rounded-2xl bg-[#0B0F17] border border-[#1E2838] hover:border-[#E5A93C]/60 p-6 transition-all group">
              <div className="flex items-center justify-between mb-4">
                <span className="text-3xl sm:text-4xl font-mono font-black text-slate-700 group-hover:text-[#F5BD47] transition-colors">
                  04
                </span>
                <span className="w-2 h-2 rounded-full bg-[#E5A93C]" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-white uppercase mb-2">
                BUILD YOUR SQUAD
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Manage your purse, make strategic decisions, and complete your squad.
              </p>
            </div>
          </div>
        </section>

        {/* 5. AUCTION ATMOSPHERE SECTION */}
        <section className="px-4 sm:px-6 py-16 sm:py-20 max-w-7xl mx-auto border-t border-[#1E2838]">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111722] border border-[#1E2838] text-[11px] font-mono font-bold text-[#F5BD47] uppercase mb-3">
              <Flame className="w-3.5 h-3.5 text-red-400" />
              <span>LIVE BIDDING SIMULATION</span>
            </div>
            {/* Heading */}
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-white uppercase tracking-tight mb-3">
              EVERY BID CHANGES THE GAME.
            </h2>
            {/* Description */}
            <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
              One player. Multiple bidders. One winning franchise. Every decision matters.
            </p>
          </div>

          {/* Interactive Player Auction Card Mockup */}
          <div className="max-w-5xl mx-auto mb-10">
            <AuctionAtmosphereCard />
          </div>

          {/* Visual Showcase: Gavel & Paddle Auction Atmosphere Banner */}
          <div className="max-w-5xl mx-auto rounded-2xl overflow-hidden border border-[#1E2838] relative bg-[#090D14]">
            <div className="relative aspect-[21/9] sm:aspect-[3/1] w-full">
              <Image
                src="/images/auction-atmosphere.jpg"
                alt="Executive Auction Gavel and Bidding Paddle in high tension cricket auction room"
                fill
                className="object-cover object-center"
                sizes="(max-width: 1200px) 100vw, 1024px"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#07090E] via-[#07090E]/60 to-transparent" />
              <div className="absolute inset-0 flex items-center p-6 sm:p-10">
                <div className="max-w-md">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-black/70 border border-[#E5A93C]/40 text-[10px] font-mono font-bold text-[#F5BD47] uppercase mb-2">
                    <Gavel className="w-3 h-3" />
                    <span>THE GAVEL DROPS ONLY ONCE</span>
                  </div>
                  <h3 className="text-lg sm:text-2xl font-black text-white uppercase tracking-tight mb-2">
                    THE ADRENALINE OF THE LIVE AUCTION FLOOR
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed hidden sm:block">
                    Every raised paddle counts. Outsmart your rivals, bait excessive bids, and secure marquee players at bargain values.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. FINAL CTA SECTION */}
        <section className="px-4 sm:px-6 py-16 sm:py-24 max-w-5xl mx-auto text-center border-t border-[#1E2838]">
          <div className="relative rounded-3xl bg-gradient-to-b from-[#111722] via-[#0B0F17] to-[#07090E] border border-[#E5A93C]/40 p-8 sm:p-14 shadow-[0_0_60px_rgba(229,169,60,0.15)] overflow-hidden">
            {/* Ambient Backlight */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-48 bg-[#E5A93C]/10 blur-[100px] rounded-full pointer-events-none" />

            <div className="relative z-10">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#161E2C] border border-[#E5A93C]/30 text-[11px] font-mono font-bold text-[#F5BD47] uppercase mb-4">
                <Sparkles className="w-3.5 h-3.5" />
                <span>CHAMPIONSHIP AWAITS</span>
              </div>

              {/* Heading */}
              <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-white uppercase tracking-tight mb-4">
                READY TO BUILD YOUR DREAM SQUAD?
              </h2>

              {/* Description */}
              <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed mb-8">
                Gather your friends. Enter the auction. Make every bid count.
              </p>

              {/* Button */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Button
                  size="lg"
                  variant="primary"
                  onClick={() => setPlayModalOpen(true)}
                  leftIcon={<Gavel className="w-5 h-5 text-black" />}
                  className="w-full sm:w-auto uppercase tracking-wider text-base px-8 py-4 shadow-xl"
                >
                  LET THE AUCTION BEGIN
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 7. FOOTER */}
      <Footer />

      {/* Start Playing Modal */}
      <StartPlayingModal
        isOpen={playModalOpen}
        onClose={() => setPlayModalOpen(false)}
      />
    </div>
  );
}
