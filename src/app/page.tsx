'use client';

import React from 'react';
import Link from 'next/link';
import {
  Gavel,
  Shield,
  Zap,
  Users,
  Trophy,
  ArrowRight,
  Clock,
  Coins,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { RoleBadge } from '@/components/ui/Badge';

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="relative px-4 sm:px-6 pt-12 pb-20 sm:pt-20 sm:pb-28 max-w-7xl mx-auto overflow-hidden">
          {/* Subtle Ambient Stadium Aura */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[350px] bg-[#CCFF00]/10 blur-[130px] rounded-full pointer-events-none" />

          <div className="relative z-10 text-center max-w-4xl mx-auto">
            {/* Tagline Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#131924] border border-[#1E2838] shadow-inner mb-6 animate-in fade-in duration-300">
              <span className="w-2 h-2 rounded-full bg-[#CCFF00] animate-pulse" />
              <span className="text-xs font-mono font-bold tracking-widest text-[#CCFF00] uppercase">
                THE MULTIPLAYER CRICKET AUCTION SIMULATOR
              </span>
            </div>

            {/* Main Title & Tagline */}
            <h1 className="text-4xl sm:text-6xl md:text-7xl font-black tracking-tight text-white uppercase leading-[1.08] mb-4">
              BUILD. BID. <span className="text-[#CCFF00] underline decoration-[#CCFF00]/40 decoration-wavy">DOMINATE.</span>
            </h1>

            <p className="text-base sm:text-xl text-slate-300 max-w-2xl mx-auto leading-relaxed mb-8">
              Experience the pulse-pounding strategy of a live franchise cricket auction. Gather your friends,
              manage your 100 Crore purse, bid in real-time, and draft the ultimate championship squad.
            </p>

            {/* Primary Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-14">
              <Link href="/rooms/create" className="w-full sm:w-auto">
                <Button size="lg" fullWidth variant="primary" leftIcon={<Gavel className="w-5 h-5 text-black" />}>
                  Create Auction Room
                </Button>
              </Link>

              <Link href="/rooms/join" className="w-full sm:w-auto">
                <Button size="lg" fullWidth variant="secondary" leftIcon={<Users className="w-5 h-5 text-slate-300" />}>
                  Join with Code
                </Button>
              </Link>

              <Link href="/auction/WARS26" className="w-full sm:w-auto">
                <Button size="lg" fullWidth variant="outline" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Try Live Auction Demo
                </Button>
              </Link>
            </div>

            {/* Hero Live Mock Showcase Card */}
            <div className="bg-[#101520]/90 border border-[#1E2838] rounded-2xl p-5 sm:p-7 shadow-[0_0_50px_rgba(0,0,0,0.6)] text-left backdrop-blur-md max-w-3xl mx-auto">
              <div className="flex items-center justify-between pb-4 border-b border-[#1E2838] mb-5">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#CCFF00] animate-pulse" />
                  <span className="text-xs font-mono font-bold uppercase text-white tracking-wider">
                    Simulated Marquee Bidding • Round 1
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Hammer Clock: <strong className="text-amber-400">00:08s</strong></span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-center">
                <div className="sm:col-span-2">
                  <div className="flex items-center gap-2 mb-1">
                    <RoleBadge role="All-Rounder" size="xs" />
                    <span className="text-[11px] font-mono text-slate-400">Marquee Pool</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-white uppercase">
                    Hardik Pandya
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    India • Fast-Bowling Clutch Finisher • Base: ₹2.00 Cr
                  </p>
                </div>

                <div className="bg-[#080B10] border border-[#1E2838] rounded-xl p-3.5 text-center sm:text-right">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block mb-0.5">
                    Highest Lead Bid
                  </span>
                  <div className="text-2xl sm:text-3xl font-black font-mono text-[#CCFF00]">
                    ₹14.50 Cr
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Held by: <strong className="text-white">Bangalore Titans</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS SECTION */}
        <section className="px-4 sm:px-6 py-16 max-w-7xl mx-auto border-t border-[#1E2838]/80">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-xs font-mono font-bold tracking-widest text-[#CCFF00] uppercase mb-2">
              BATTLE TESTED AUCTION PIPELINE
            </h2>
            <h3 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
              HOW IPL BID WARS WORKS
            </h3>
            <p className="text-sm text-slate-400 mt-2">
              From room lobby to dropping the gavel, our simulator mirrors the tactical depth of real franchise cricket auctions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {/* Step 1 */}
            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6 relative group hover:border-[#CCFF00]/40 transition-all">
              <div className="text-3xl font-mono font-black text-slate-700 group-hover:text-[#CCFF00] transition-colors mb-4">
                01
              </div>
              <h4 className="text-lg font-bold text-white mb-2">Create & Customize Room</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Configure starting purse (₹100-120 Cr), timer thresholds, squad size caps (18-25 players), and invite up to 10 friends with private room codes.
              </p>
            </div>

            {/* Step 2 */}
            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6 relative group hover:border-[#CCFF00]/40 transition-all">
              <div className="text-3xl font-mono font-black text-slate-700 group-hover:text-[#CCFF00] transition-colors mb-4">
                02
              </div>
              <h4 className="text-lg font-bold text-white mb-2">Claim Franchise Identity</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Choose from 10 fictional cricket powerhouse franchises. Manage your allocated purse, balance sheet, and retention strategies before the first lot is drawn.
              </p>
            </div>

            {/* Step 3 */}
            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6 relative group hover:border-[#CCFF00]/40 transition-all">
              <div className="text-3xl font-mono font-black text-slate-700 group-hover:text-[#CCFF00] transition-colors mb-4">
                03
              </div>
              <h4 className="text-lg font-bold text-white mb-2">Live Real-Time Bidding</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Outbid rivals in real-time. Feel the intensity of dynamic increments, counter-bids, and countdown pressure as the hammer goes once, twice, and sold!
              </p>
            </div>

            {/* Step 4 */}
            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6 relative group hover:border-[#CCFF00]/40 transition-all">
              <div className="text-3xl font-mono font-black text-slate-700 group-hover:text-[#CCFF00] transition-colors mb-4">
                04
              </div>
              <h4 className="text-lg font-bold text-white mb-2">Analyze Squad & Dominate</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Review complete roster composition, balance between Indian talent and overseas match-winners, purse efficiency, and celebrate the draft champions.
              </p>
            </div>
          </div>
        </section>

        {/* CORE FEATURES GRID */}
        <section className="px-4 sm:px-6 py-16 max-w-7xl mx-auto border-t border-[#1E2838]/80">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-xs font-mono font-bold tracking-widest text-[#CCFF00] uppercase mb-2">
              BUILT FOR STRATEGISTS
            </h2>
            <h3 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
              COMPETITIVE GAMING FEATURES
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6">
              <Coins className="w-8 h-8 text-[#CCFF00] mb-4" />
              <h4 className="text-base font-bold text-white mb-2">Dynamic Purse Engine</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Real-time purse accounting verifies every single bid against your remaining balance and required minimum squad fill rules.
              </p>
            </div>

            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6">
              <Clock className="w-8 h-8 text-amber-400 mb-4" />
              <h4 className="text-base font-bold text-white mb-2">Precision Hammer Clock</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Tactile countdown timer with Going Once, Going Twice warnings and visual color shifts that create genuine bidding tension.
              </p>
            </div>

            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6">
              <Shield className="w-8 h-8 text-sky-400 mb-4" />
              <h4 className="text-base font-bold text-white mb-2">Overseas Quota Controls</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Built-in guardrails prevent exceeding the 8-player overseas limit, enforcing authentic tournament squad composition.
              </p>
            </div>

            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6">
              <Zap className="w-8 h-8 text-[#CCFF00] mb-4" />
              <h4 className="text-base font-bold text-white mb-2">Rapid Mobile Landscape UI</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Custom-engineered layout specifically optimized for phones held horizontally (844×390) so auction buttons are always at your fingertips.
              </p>
            </div>

            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6">
              <Trophy className="w-8 h-8 text-amber-500 mb-4" />
              <h4 className="text-base font-bold text-white mb-2">Multiple Auction Formats</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Supports full Mega Auctions with Marquee pools, Mini Auctions for mid-season drafts, and Rapid Blitz modes for quick sessions.
              </p>
            </div>

            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6">
              <Users className="w-8 h-8 text-purple-400 mb-4" />
              <h4 className="text-base font-bold text-white mb-2">Private Multiplayer Lobbies</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Generate simple 6-character room codes. Friends join in seconds without cumbersome signup barriers.
              </p>
            </div>
          </div>
        </section>

        {/* BOTTOM CTA BANNER */}
        <section className="px-4 sm:px-6 py-16 max-w-5xl mx-auto text-center">
          <div className="bg-gradient-to-b from-[#131924] to-[#0A0E15] border border-[#CCFF00]/30 rounded-3xl p-8 sm:p-12 shadow-[0_0_50px_rgba(204,255,0,0.12)]">
            <h2 className="text-3xl sm:text-5xl font-black text-white uppercase tracking-tight mb-4">
              READY FOR THE FIRST LOT?
            </h2>
            <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto mb-8">
              Step onto the auction floor. Choose your franchise, test your nerve against rival managers, and build a dynasty.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/rooms/create">
                <Button size="lg" variant="primary" leftIcon={<Gavel className="w-5 h-5 text-black" />}>
                  Create Auction Room
                </Button>
              </Link>
              <Link href="/auction/WARS26">
                <Button size="lg" variant="secondary" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Launch Interactive Demo
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
