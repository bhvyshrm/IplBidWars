'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { RoleBadge, OverseasBadge } from '@/components/ui/Badge';
import { INITIAL_FRANCHISES } from '@/lib/mock-data';
import { formatCrores } from '@/lib/utils';
import {
  Trophy,
  ArrowRight,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';

export default function AuctionResultsPage() {
  const [activeTab, setActiveTab] = useState<'standings' | 'records' | 'unsold'>('standings');

  // Key Records
  const records = [
    {
      title: 'Most Expensive Signee',
      player: 'Hardik Pandya',
      team: 'Bangalore Titans',
      amount: 14.5,
      role: 'All-Rounder',
      isOverseas: false,
    },
    {
      title: 'Highest Overseas Purchase',
      player: 'Heinrich Klaasen',
      team: 'Hyderabad Hawks',
      amount: 18.0,
      role: 'Wicketkeeper',
      isOverseas: true,
    },
    {
      title: 'Best Value Deal',
      player: 'Rinku Singh',
      team: 'Kolkata Knights',
      amount: 4.5,
      role: 'Batter',
      isOverseas: false,
    },
    {
      title: 'Biggest Remaining Purse',
      player: 'Punjab Pride',
      team: 'Punjab Pride',
      amount: 98.0,
      role: 'Purse Retained',
      isOverseas: false,
    },
  ];

  // Unsold players demo pool
  const unsoldPool = [
    { name: 'David Warner', role: 'Batter' as const, basePrice: 2.0, nationality: 'Australia', isOverseas: true },
    { name: 'Steve Smith', role: 'Batter' as const, basePrice: 2.0, nationality: 'Australia', isOverseas: true },
    { name: 'Umesh Yadav', role: 'Bowler' as const, basePrice: 1.0, nationality: 'India', isOverseas: false },
    { name: 'Adil Rashid', role: 'Bowler' as const, basePrice: 1.5, nationality: 'England', isOverseas: true },
    { name: 'Jimmy Neesham', role: 'All-Rounder' as const, basePrice: 1.0, nationality: 'New Zealand', isOverseas: true },
  ];

  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Concluded Celebration Hero */}
        <div className="bg-[#101520] border-2 border-[#CCFF00]/40 rounded-3xl p-6 sm:p-10 mb-8 text-center relative overflow-hidden shadow-[0_0_60px_rgba(204,255,0,0.12)]">
          <div className="absolute inset-0 bg-radial from-[#CCFF00]/10 via-transparent to-transparent pointer-events-none" />

          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#CCFF00] to-[#84CC16] p-0.5 mx-auto mb-4 flex items-center justify-center shadow-[0_0_30px_rgba(204,255,0,0.35)]">
            <div className="w-full h-full bg-[#080B10] rounded-[14px] flex items-center justify-center">
              <Trophy className="w-8 h-8 text-[#CCFF00]" />
            </div>
          </div>

          <div className="inline-block px-3 py-1 rounded-full bg-[#CCFF00]/15 border border-[#CCFF00]/40 text-[#CCFF00] font-mono font-bold text-xs uppercase tracking-widest mb-2">
            TOURNAMENT DRAFT COMPLETE
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white uppercase tracking-tight mb-2">
            Auction Draft Results
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto mb-6">
            All 10 franchises have concluded their bidding campaigns. Review the final spending ledger, roster distribution, and record-breaking contracts.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/auction/WARS26">
              <Button size="md" variant="secondary" leftIcon={<RotateCcw className="w-4 h-4 text-[#CCFF00]" />}>
                Re-Enter Auction Demo
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button size="md" variant="primary" rightIcon={<ArrowRight className="w-4 h-4 text-black" />}>
                Back to Dashboard
              </Button>
            </Link>
          </div>
        </div>

        {/* Record Cards Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {records.map((rec, i) => (
            <div
              key={i}
              className="bg-[#101520] border border-[#1E2838] rounded-2xl p-4 flex flex-col justify-between hover:border-[#CCFF00]/40 transition-colors"
            >
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block mb-1">
                  {rec.title}
                </span>
                <h3 className="font-extrabold text-white text-base leading-tight">
                  {rec.player}
                </h3>
                <span className="text-xs text-slate-400 mt-0.5 block">{rec.team}</span>
              </div>
              <div className="mt-4 pt-3 border-t border-[#1E2838] flex items-center justify-between">
                <span className="text-[11px] text-slate-500 font-mono">Contract</span>
                <span className="font-mono font-black text-[#CCFF00] text-lg">
                  {formatCrores(rec.amount)}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Results Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-[#1E2838] pb-3 mb-6">
          <button
            onClick={() => setActiveTab('standings')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'standings'
                ? 'bg-[#182313] text-[#CCFF00] border border-[#CCFF00]/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Franchise Final Standings
          </button>
          <button
            onClick={() => setActiveTab('unsold')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'unsold'
                ? 'bg-[#182313] text-[#CCFF00] border border-[#CCFF00]/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span>Unsold Reserve Pool ({unsoldPool.length})</span>
          </button>
        </div>

        {/* Tab 1: Franchise Final Standings */}
        {activeTab === 'standings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
            {INITIAL_FRANCHISES.map((f, idx) => (
              <div
                key={f.id}
                className="bg-[#101520] border border-[#1E2838] rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div
                  className="h-2 w-full"
                  style={{
                    background: `linear-gradient(90deg, ${f.primaryColor}, ${f.secondaryColor || '#080B10'})`,
                  }}
                />

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm text-white"
                          style={{ backgroundColor: f.primaryColor }}
                        >
                          {f.shortName}
                        </div>
                        <div>
                          <h3 className="font-extrabold text-white text-base leading-tight">
                            {f.name}
                          </h3>
                          <span className="text-xs text-slate-400 font-medium">
                            {f.claimedBy || 'Unmanaged'}
                          </span>
                        </div>
                      </div>

                      <span className="font-mono text-xs text-slate-500 font-bold">
                        #{idx + 1}
                      </span>
                    </div>

                    {/* Financial details */}
                    <div className="bg-[#0A0E15] rounded-xl p-3 border border-[#1E2838] mb-4 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Total Spent:</span>
                        <span className="font-mono font-bold text-white">
                          {formatCrores(f.spent)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Remaining Purse:</span>
                        <span className="font-mono font-bold text-[#CCFF00]">
                          {formatCrores(f.purse)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Roster Capacity:</span>
                        <span className="font-mono text-slate-200">
                          {f.slotsFilled} / {f.totalSlots} Players ({f.overseasFilled} OS)
                        </span>
                      </div>
                    </div>

                    {/* Star signees */}
                    {f.starPlayers && (
                      <div className="text-xs text-slate-400 mb-2">
                        <span className="text-slate-500 block mb-1">Key Marquee Signings:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {f.starPlayers.map((name, si) => (
                            <span
                              key={si}
                              className="px-2 py-0.5 rounded-md bg-[#161D2B] border border-[#1E2838] text-[11px] text-slate-300 font-medium"
                            >
                              {name}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#1E2838] mt-3">
                    <Link href="/squad">
                      <Button fullWidth size="sm" variant="outline">
                        Inspect Complete Roster
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tab 2: Unsold Reserve Pool */}
        {activeTab === 'unsold' && (
          <div className="bg-[#101520] border border-[#1E2838] rounded-2xl overflow-hidden mb-8">
            <div className="p-5 border-b border-[#1E2838] flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-white text-base">
                  Unsold Players Reserve Pool
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Players who received no qualifying bids during initial marquee and round draws.
                </p>
              </div>
              <span className="text-xs font-mono text-rose-400 bg-rose-500/15 border border-rose-500/30 px-3 py-1 rounded-full">
                Eligible for Accelerated Draft
              </span>
            </div>

            <div className="divide-y divide-[#1E2838]">
              {unsoldPool.map((p, idx) => (
                <div key={idx} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#080B10] border border-[#1E2838] flex items-center justify-center font-bold text-slate-400 text-xs">
                      #{idx + 1}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">{p.name}</span>
                        {p.isOverseas && <OverseasBadge size="xs" />}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                        <RoleBadge role={p.role} size="xs" />
                        <span>•</span>
                        <span>{p.nationality}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] font-mono uppercase text-slate-500 block">Base Price</span>
                    <span className="font-mono font-bold text-slate-300 text-xs">
                      {formatCrores(p.basePrice)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
