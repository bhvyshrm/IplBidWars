'use client';

import React from 'react';
import Link from 'next/link';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { StatCard } from '@/components/ui/StatCard';
import {
  Users,
  Trophy,
  Plus,
  Play,
  ArrowRight,
  Clock,
  Coins,
  Sparkles,
  Bot,
  Lock,
  Flame,
} from 'lucide-react';

export default function DashboardPage() {
  const recentAuctions = [
    {
      id: 'WARS26',
      name: 'Grand Auction League 2026',
      type: 'Mega Auction (₹100 Cr)',
      status: 'LIVE_AUCTION',
      participants: 9,
      maxParticipants: 10,
      currentRound: 'Marquee Pool 1',
      lastActive: 'Just now',
      actionUrl: '/auction/WARS26',
    },
    {
      id: 'LOBBY01',
      name: 'Weekend Champions Draft',
      type: 'Standard (₹100 Cr)',
      status: 'LOBBY',
      participants: 6,
      maxParticipants: 8,
      currentRound: 'Waiting for Host',
      lastActive: '3 mins ago',
      actionUrl: '/lobby/WARS26',
    },
    {
      id: 'COMPL02',
      name: 'Premier Season 18 Replay',
      type: 'Mega Auction (₹120 Cr)',
      status: 'COMPLETED',
      participants: 10,
      maxParticipants: 10,
      currentRound: 'Auction Concluded',
      lastActive: 'Yesterday',
      actionUrl: '/results',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Welcome Profile Banner */}
        <div className="bg-[#101520] border border-[#1E2838] rounded-3xl p-6 sm:p-8 mb-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-[#CCFF00]/10 via-transparent to-transparent pointer-events-none rounded-full blur-3xl -mr-20 -mt-20" />

          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-[#CCFF00] to-[#84CC16] p-0.5 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(204,255,0,0.25)]">
                <div className="w-full h-full bg-[#080B10] rounded-[14px] flex items-center justify-center font-black text-2xl text-[#CCFF00]">
                  AP
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#CCFF00] font-bold">
                    CAPTAIN & FRANCHISE MANAGER
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    ONLINE
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight">
                  Welcome back, AuctioneerPro
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Leading <strong className="text-white">Bangalore Titans</strong> • Active Season Purse:{' '}
                  <strong className="text-[#CCFF00] font-mono">₹85.50 Cr</strong>
                </p>
              </div>
            </div>

            {/* Quick Room Action CTAs */}
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <Link href="/rooms/create" className="flex-1 sm:flex-none">
                <Button fullWidth size="md" variant="primary" leftIcon={<Plus className="w-4 h-4 text-black" />}>
                  Create Room
                </Button>
              </Link>
              <Link href="/rooms/join" className="flex-1 sm:flex-none">
                <Button fullWidth size="md" variant="secondary" leftIcon={<Users className="w-4 h-4 text-slate-300" />}>
                  Join Room
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Career Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard
            label="Auctions Played"
            value="14"
            subValue="11 Completed, 3 Ongoing"
            icon={<Trophy className="w-4 h-4" />}
          />
          <StatCard
            label="Remaining Purse"
            value="₹85.5 Cr"
            subValue="Avg. ₹3.86 Cr per remaining slot"
            accentColor="#CCFF00"
            icon={<Coins className="w-4 h-4" />}
          />
          <StatCard
            label="Squad Fill Rate"
            value="6 / 22"
            subValue="2 Overseas, 4 Domestic Icons"
            icon={<Users className="w-4 h-4" />}
          />
          <StatCard
            label="Highest Bid Made"
            value="₹21.0 Cr"
            subValue="Acquired Virat Kohli"
            accentColor="#F59E0B"
            icon={<Flame className="w-4 h-4" />}
          />
        </div>

        {/* Content Layout: Left = Active Auctions, Right = Game Modes */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Active & Recent Auctions (2 Cols) */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white uppercase tracking-wide flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#CCFF00]" />
                <span>Your Auction Rooms</span>
              </h2>
              <span className="text-xs font-mono text-slate-400">3 Sessions Available</span>
            </div>

            <div className="space-y-3">
              {recentAuctions.map((auction) => (
                <div
                  key={auction.id}
                  className="bg-[#101520] border border-[#1E2838] hover:border-[#2A384E] rounded-2xl p-5 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#0A0E15] text-[#CCFF00] border border-[#1E2838] font-bold">
                        {auction.id}
                      </span>
                      {auction.status === 'LIVE_AUCTION' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#CCFF00]/15 text-[#CCFF00] border border-[#CCFF00]/30 animate-pulse">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#CCFF00]" />
                          LIVE BIDDING
                        </span>
                      ) : auction.status === 'LOBBY' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
                          WAITING LOBBY
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-400 border border-slate-700">
                          CONCLUDED
                        </span>
                      )}
                      <span className="text-xs text-slate-400">• {auction.type}</span>
                    </div>

                    <h3 className="font-extrabold text-white text-base group-hover:text-[#CCFF00] transition-colors truncate">
                      {auction.name}
                    </h3>

                    <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-500" />
                        <span>{auction.participants}/{auction.maxParticipants} Managers</span>
                      </span>
                      <span>•</span>
                      <span>{auction.currentRound}</span>
                    </div>
                  </div>

                  <Link href={auction.actionUrl} className="shrink-0">
                    <Button
                      size="sm"
                      variant={auction.status === 'LIVE_AUCTION' ? 'primary' : 'outline'}
                      rightIcon={<ArrowRight className="w-4 h-4" />}
                    >
                      {auction.status === 'LIVE_AUCTION'
                        ? 'Enter Auction'
                        : auction.status === 'LOBBY'
                        ? 'Open Lobby'
                        : 'View Results'}
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          </div>

          {/* Game Modes Showcase (1 Col) */}
          <div className="space-y-4">
            <h2 className="text-lg font-black text-white uppercase tracking-wide flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#CCFF00]" />
              <span>Auction Game Modes</span>
            </h2>

            {/* Mode 1: Multiplayer Live Rooms */}
            <div className="bg-[#101520] border border-[#CCFF00]/40 rounded-2xl p-5 relative overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#CCFF00] bg-[#CCFF00]/15 px-2 py-0.5 rounded border border-[#CCFF00]/30">
                  FEATURED MODE
                </span>
                <span className="text-xs font-mono text-slate-400">Active</span>
              </div>
              <h3 className="text-base font-bold text-white mb-1">Multiplayer Private Room</h3>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                Host an authentic room with room codes. Outsmart human managers across all marquee rounds.
              </p>
              <Link href="/rooms/create">
                <Button fullWidth size="sm" variant="primary">
                  Launch New Room
                </Button>
              </Link>
            </div>

            {/* Mode 2: Solo Bot Practice Simulator */}
            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400 bg-sky-500/15 px-2 py-0.5 rounded border border-sky-500/30 flex items-center gap-1">
                  <Bot className="w-3 h-3" />
                  <span>SIMULATED BOT SANDBOX</span>
                </span>
              </div>
              <h3 className="text-base font-bold text-white mb-1">Solo Practice Arena</h3>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                Test your bidding discipline, purse conservation, and hammer tactics against automated AI franchise bots.
              </p>
              <Link href="/auction/WARS26">
                <Button fullWidth size="sm" variant="secondary" leftIcon={<Play className="w-3.5 h-3.5 text-[#CCFF00]" />}>
                  Play Solo Demo
                </Button>
              </Link>
            </div>

            {/* Mode 3: Ranked Franchise League (Future Mode) */}
            <div className="bg-[#0C1018] border border-[#1E2838] opacity-70 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 bg-slate-800 px-2 py-0.5 rounded border border-slate-700 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-slate-500" />
                  <span>COMING SOON</span>
                </span>
              </div>
              <h3 className="text-base font-bold text-slate-300 mb-1">Ranked Franchise League</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Competitive ladder with ELO matchmaking, seasonal drafts, and simulated match playoffs.
              </p>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
