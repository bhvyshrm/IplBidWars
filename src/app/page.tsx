'use client';

import React from 'react';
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
  Radio,
  BarChart3,
  Flame,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { AuctionAtmosphereCard } from '@/components/home/AuctionAtmosphereCard';

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col stadium-bg text-[#F8FAFC] selection:bg-[#C7F36B] selection:text-[#090B10]">
      {/* 1. NAVIGATION BAR */}
      <TopNavigation />

      <main className="flex-1">
        {/* 2. HERO SECTION */}
        <section className="relative px-4 sm:px-6 pt-8 pb-14 sm:pt-14 sm:pb-18 max-w-7xl mx-auto overflow-hidden">
          {/* Background Stadium Glow & Ambience */}
          <div className="absolute top-1/4 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[650px] h-[350px] bg-[#C7F36B]/10 blur-[130px] rounded-full pointer-events-none" />
          <div className="absolute top-1/2 right-1/4 w-[450px] h-[300px] bg-[#FF9F43]/10 blur-[120px] rounded-full pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Headings, Copy & CTAs */}
            <div className="lg:col-span-7 text-center lg:text-left">
              {/* Product Concept Tagline Pill */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141821] border border-[#C7F36B]/30 shadow-inner mb-5">
                <span className="w-2 h-2 rounded-full bg-[#C7F36B] animate-pulse" />
                <span className="text-xs font-mono font-black tracking-widest text-[#C7F36B] uppercase">
                  BUILD. BID. DOMINATE.
                </span>
              </div>

              {/* Main Heading */}
              <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight text-[#F8FAFC] uppercase leading-[1.05] mb-3">
                BUILD YOUR DREAM XI.
              </h1>

              {/* Secondary Heading */}
              <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-[#C7F36B] uppercase tracking-wide mb-4">
                BID BIG. PLAY SMART. WIN IT ALL.
              </h2>

              {/* Description */}
              <p className="text-sm sm:text-base md:text-lg text-[#929BAA] max-w-2xl mx-auto lg:mx-0 leading-relaxed mb-8">
                Your friends. Your franchise. Your auction. Build a dream cricket squad by competing in an exciting player auction.
              </p>

              {/* Primary & Secondary CTAs */}
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 mb-10">
                <Link href="/rooms" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    variant="primary"
                    leftIcon={<Gavel className="w-5 h-5 text-[#090B10]" />}
                    className="w-full uppercase tracking-wider font-black shadow-[0_0_25px_rgba(199,243,107,0.35)]"
                  >
                    START PLAYING
                  </Button>
                </Link>

                <a href="#how-to-play" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    variant="outline"
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                    className="w-full uppercase tracking-wider font-bold"
                  >
                    HOW TO PLAY
                  </Button>
                </a>
              </div>

              {/* Compact Highlight Badges */}
              <div className="grid grid-cols-3 gap-3 pt-6 border-t border-[#242D3D] max-w-lg mx-auto lg:mx-0 text-left">
                <div className="bg-[#141821] border border-[#242D3D] rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[#C7F36B] text-xs font-mono font-bold uppercase mb-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>LOBBIES</span>
                  </div>
                  <p className="text-[11px] text-[#929BAA]">
                    Private rooms for 2–10 friends.
                  </p>
                </div>

                <div className="bg-[#141821] border border-[#242D3D] rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[#FF9F43] text-xs font-mono font-bold uppercase mb-1">
                    <Coins className="w-3.5 h-3.5" />
                    <span>PURSE</span>
                  </div>
                  <p className="text-[11px] text-[#929BAA]">
                    Manage ₹120 Crore virtual budget.
                  </p>
                </div>

                <div className="bg-[#141821] border border-[#242D3D] rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[#F5C451] text-xs font-mono font-bold uppercase mb-1">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>SQUAD</span>
                  </div>
                  <p className="text-[11px] text-[#929BAA]">
                    Draft 18–25 player squads.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column: Hero Visual Asset (Championship Trophy with Floating Game Visuals) */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-md rounded-3xl overflow-hidden border border-[#242D3D] hover:border-[#C7F36B]/50 bg-[#141821] shadow-[0_20px_60px_rgba(0,0,0,0.9)] group transition-all duration-300">
                {/* Visual Image container with 4:5 ratio */}
                <div className="relative aspect-[4/5] w-full">
                  <Image
                    src="/images/trophy-hero.jpg"
                    alt="Championship Cricket Trophy under stadium lighting"
                    fill
                    priority
                    className="object-cover object-center group-hover:scale-[1.03] transition-transform duration-700"
                    sizes="(max-width: 1024px) 100vw, 450px"
                  />
                  {/* Subtle Dark Vignette & Electric Rim Glow */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-transparent to-transparent opacity-95" />
                  <div className="absolute inset-0 bg-radial-gradient from-transparent to-[#090B10]/60 pointer-events-none" />
                </div>

                {/* Floating Game Card 1: Top Floating Hammer Badge */}
                <div className="absolute top-4 right-4 bg-[#090B10]/90 backdrop-blur-md border border-[#C7F36B]/40 rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-lg animate-float">
                  <div className="w-6 h-6 rounded-lg bg-[#C7F36B]/15 flex items-center justify-center text-[#C7F36B]">
                    <Gavel className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-left">
                    <span className="text-[9px] font-mono text-[#929BAA] uppercase block">Clock</span>
                    <span className="text-xs font-mono font-black text-[#C7F36B]">15s GAVEL</span>
                  </div>
                </div>

                {/* Floating Game Card 2: Floating Live Bid Badge */}
                <div className="absolute top-20 left-4 bg-[#090B10]/90 backdrop-blur-md border border-[#FF9F43]/40 rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-lg">
                  <span className="w-2 h-2 rounded-full bg-[#FF9F43] animate-ping" />
                  <div className="text-left">
                    <span className="text-[9px] font-mono text-[#929BAA] uppercase block">Current Bid</span>
                    <span className="text-xs font-mono font-black text-[#F8FAFC]">₹14.50 Cr</span>
                  </div>
                </div>

                {/* Bottom Trophy Banner */}
                <div className="absolute bottom-4 left-4 right-4 bg-[#141821]/95 backdrop-blur-md border border-[#242D3D] rounded-2xl p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#C7F36B]/15 border border-[#C7F36B]/40 flex items-center justify-center text-[#C7F36B]">
                      <Trophy className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#929BAA] block">
                        THE CHAMPIONSHIP GLORY
                      </span>
                      <h4 className="text-xs sm:text-sm font-black uppercase text-[#F8FAFC] tracking-tight">
                        IPL BID WARS ARENA
                      </h4>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-[#090B10] bg-[#C7F36B] px-2 py-0.5 rounded-lg shadow-[0_0_10px_rgba(199,243,107,0.3)]">
                    2026 EDITION
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. HOW TO PLAY SECTION */}
        <section id="how-to-play" className="px-4 sm:px-6 py-14 sm:py-20 max-w-7xl mx-auto border-t border-[#242D3D]">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141821] border border-[#242D3D] text-[11px] font-mono font-bold text-[#C7F36B] uppercase mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>THE GAMEPLAY ROADMAP</span>
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#F8FAFC] uppercase tracking-tight">
              HOW DOES THE GAME WORK?
            </h2>
            <p className="text-xs sm:text-sm text-[#929BAA] mt-2">
              Four compact steps from lobby creation to the final hammer drop.
            </p>
          </div>

          {/* Connected Steps Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Step 1 */}
            <div className="relative rounded-2xl bg-[#141821] border border-[#242D3D] hover:border-[#C7F36B]/60 p-6 transition-all group">
              <div className="flex items-center justify-between mb-4">
                <span className="text-3xl sm:text-4xl font-mono font-black text-[#242D3D] group-hover:text-[#C7F36B] transition-colors">
                  01
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#C7F36B]" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-[#F8FAFC] uppercase mb-2">
                CREATE A ROOM
              </h3>
              <p className="text-xs text-[#929BAA] leading-relaxed">
                Start a private auction with friends. Set your purse budget, squad limits, and hammer timer.
              </p>
            </div>

            {/* Step 2 */}
            <div className="relative rounded-2xl bg-[#141821] border border-[#242D3D] hover:border-[#C7F36B]/60 p-6 transition-all group">
              <div className="flex items-center justify-between mb-4">
                <span className="text-3xl sm:text-4xl font-mono font-black text-[#242D3D] group-hover:text-[#C7F36B] transition-colors">
                  02
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF9F43]" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-[#F8FAFC] uppercase mb-2">
                PICK YOUR FRANCHISE
              </h3>
              <p className="text-xs text-[#929BAA] leading-relaxed">
                Choose your team and get ready. Select from 10 distinct custom cricket franchises.
              </p>
            </div>

            {/* Step 3 */}
            <div className="relative rounded-2xl bg-[#141821] border border-[#242D3D] hover:border-[#C7F36B]/60 p-6 transition-all group">
              <div className="flex items-center justify-between mb-4">
                <span className="text-3xl sm:text-4xl font-mono font-black text-[#242D3D] group-hover:text-[#C7F36B] transition-colors">
                  03
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#F5C451]" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-[#F8FAFC] uppercase mb-2">
                BID FOR PLAYERS
              </h3>
              <p className="text-xs text-[#929BAA] leading-relaxed">
                Compete with friends to sign players. Raise the paddle, trigger rival bidding wars, and beat the clock.
              </p>
            </div>

            {/* Step 4 */}
            <div className="relative rounded-2xl bg-[#141821] border border-[#242D3D] hover:border-[#C7F36B]/60 p-6 transition-all group">
              <div className="flex items-center justify-between mb-4">
                <span className="text-3xl sm:text-4xl font-mono font-black text-[#242D3D] group-hover:text-[#C7F36B] transition-colors">
                  04
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#C7F36B]" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-[#F8FAFC] uppercase mb-2">
                BUILD YOUR DREAM XI
              </h3>
              <p className="text-xs text-[#929BAA] leading-relaxed">
                Manage your purse and create your squad. Balance top-order power hitters, all-rounders, and death bowlers.
              </p>
            </div>
          </div>
        </section>

        {/* 4. SMALL FEATURE SECTION */}
        <section id="about" className="px-4 sm:px-6 py-14 sm:py-20 max-w-7xl mx-auto border-t border-[#242D3D]">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141821] border border-[#242D3D] text-[11px] font-mono font-bold text-[#FF9F43] uppercase mb-3">
              <Shield className="w-3.5 h-3.5" />
              <span>KEY FEATURES</span>
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#F8FAFC] uppercase tracking-tight mb-3">
              DESIGNED FOR COMPETITIVE CRICKET GAMERS
            </h2>
            <p className="text-sm sm:text-base text-[#929BAA] leading-relaxed">
              Every detail engineered to replicate the adrenaline, tension, and strategy of a real-life IPL auction room.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Feature 1: Private Multiplayer Rooms */}
            <div className="rounded-2xl bg-[#141821] border border-[#242D3D] hover:border-[#C7F36B]/50 p-6 sm:p-7 transition-all group flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-[#C7F36B]/10 border border-[#C7F36B]/30 flex items-center justify-center text-[#C7F36B] mb-5 group-hover:scale-105 transition-transform">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-black text-[#F8FAFC] uppercase tracking-tight mb-2.5">
                  Private Multiplayer Rooms
                </h3>
                <p className="text-xs sm:text-sm text-[#929BAA] leading-relaxed">
                  Host custom rooms for 2–10 players with unique room codes. Set your own starting purse, minimum and maximum squad sizes, and hammer countdown limits.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#242D3D] flex items-center justify-between text-xs font-mono text-[#929BAA]">
                <span>Lobby Capacity:</span>
                <span className="font-bold text-[#C7F36B]">2–10 Players</span>
              </div>
            </div>

            {/* Feature 2: Real-Time Auction Experience (Marked as Preview) */}
            <div className="rounded-2xl bg-[#141821] border border-[#242D3D] hover:border-[#FF9F43]/50 p-6 sm:p-7 transition-all group flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-xl bg-[#FF9F43]/10 border border-[#FF9F43]/30 flex items-center justify-center text-[#FF9F43] group-hover:scale-105 transition-transform">
                    <Radio className="w-6 h-6" />
                  </div>
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-[#FF9F43]/15 text-[#FF9F43] border border-[#FF9F43]/30">
                    INTERACTIVE PREVIEW
                  </span>
                </div>
                <h3 className="text-xl font-black text-[#F8FAFC] uppercase tracking-tight mb-2.5">
                  Real-Time Auction Experience
                </h3>
                <p className="text-xs sm:text-sm text-[#929BAA] leading-relaxed">
                  Experience live bidding paddle actions, a dynamic ticking hammer countdown, instant rival counter-bids, and theatrical SOLD and UNSOLD animations.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#242D3D] flex items-center justify-between text-xs font-mono text-[#929BAA]">
                <span>Engine State:</span>
                <span className="font-bold text-[#FF9F43]">Interactive Prototype</span>
              </div>
            </div>

            {/* Feature 3: Squad Building Strategy */}
            <div className="rounded-2xl bg-[#141821] border border-[#242D3D] hover:border-[#F5C451]/50 p-6 sm:p-7 transition-all group flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-[#F5C451]/10 border border-[#F5C451]/30 flex items-center justify-center text-[#F5C451] mb-5 group-hover:scale-105 transition-transform">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-black text-[#F8FAFC] uppercase tracking-tight mb-2.5">
                  Squad Building Strategy
                </h3>
                <p className="text-xs sm:text-sm text-[#929BAA] leading-relaxed">
                  Real-time budget tracking, overseas player quotas (max 8), slot monitoring, and squad balance metrics keep every franchise on their toes.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#242D3D] flex items-center justify-between text-xs font-mono text-[#929BAA]">
                <span>Purse Tracking:</span>
                <span className="font-bold text-[#F5C451]">Live Ledger & Slots</span>
              </div>
            </div>
          </div>
        </section>

        {/* 5. INTERACTIVE AUCTION ATMOSPHERE SECTION */}
        <section className="px-4 sm:px-6 py-14 sm:py-20 max-w-7xl mx-auto border-t border-[#242D3D]">
          <div className="text-center max-w-3xl mx-auto mb-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141821] border border-[#242D3D] text-[11px] font-mono font-bold text-[#C7F36B] uppercase mb-3">
              <Flame className="w-3.5 h-3.5 text-[#FF9F43]" />
              <span>TEST THE BIDDING ENGINE</span>
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#F8FAFC] uppercase tracking-tight mb-3">
              EVERY BID CHANGES THE GAME.
            </h2>
            <p className="text-sm sm:text-base text-[#929BAA] max-w-xl mx-auto leading-relaxed">
              Test the paddle mechanics below, watch the timer respond, and feel the high-tension auction atmosphere.
            </p>
          </div>

          {/* Interactive Player Auction Card Mockup */}
          <div className="max-w-5xl mx-auto mb-10">
            <AuctionAtmosphereCard />
          </div>
        </section>

        {/* 6. FINAL CTA SECTION */}
        <section className="px-4 sm:px-6 py-14 sm:py-22 max-w-5xl mx-auto text-center border-t border-[#242D3D]">
          <div className="relative rounded-3xl bg-gradient-to-b from-[#141821] via-[#0D1017] to-[#090B10] border border-[#C7F36B]/30 p-8 sm:p-14 shadow-[0_0_60px_rgba(199,243,107,0.12)] overflow-hidden">
            {/* Ambient Backlight */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-48 bg-[#C7F36B]/15 blur-[100px] rounded-full pointer-events-none" />

            <div className="relative z-10">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1C2330] border border-[#C7F36B]/30 text-[11px] font-mono font-bold text-[#C7F36B] uppercase mb-4">
                <Sparkles className="w-3.5 h-3.5" />
                <span>CHAMPIONSHIP AWAITS</span>
              </div>

              {/* Exact Requested Heading */}
              <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-[#F8FAFC] uppercase tracking-tight mb-4">
                YOUR AUCTION. YOUR STRATEGY. YOUR LEGACY.
              </h2>

              {/* Description */}
              <p className="text-sm sm:text-base text-[#929BAA] max-w-xl mx-auto leading-relaxed mb-8">
                Gather your friends. Select your franchise. Dominate the hammer floor.
              </p>

              {/* Exact Requested Button: LET'S PLAY -> /rooms */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link href="/rooms" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    variant="primary"
                    leftIcon={<Gavel className="w-5 h-5 text-[#090B10]" />}
                    className="w-full sm:w-auto uppercase tracking-wider text-base px-8 py-4 shadow-xl font-black"
                  >
                    LET&apos;S PLAY
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 7. FOOTER */}
      <Footer />
    </div>
  );
}
