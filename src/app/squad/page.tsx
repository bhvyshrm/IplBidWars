'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { StatCard } from '@/components/ui/StatCard';
import { SquadCompositionBar } from '@/components/squad/SquadCompositionBar';
import { SquadRosterTable } from '@/components/squad/SquadRosterTable';
import { INITIAL_FRANCHISES, MOCK_SQUAD_PLAYERS } from '@/lib/mock-data';
import { formatCrores } from '@/lib/utils';
import {
  Shield,
  Coins,
  Users,
  Gavel,
  TrendingDown,
  Sparkles,
} from 'lucide-react';

export default function SquadManagementPage() {
  const [selectedFranchiseId, setSelectedFranchiseId] = useState('blr-titans');
  const squadPlayers = MOCK_SQUAD_PLAYERS;

  const selectedFranchise =
    INITIAL_FRANCHISES.find((f) => f.id === selectedFranchiseId) || INITIAL_FRANCHISES[0];

  const totalSpent = squadPlayers.reduce((acc, p) => acc + p.boughtFor, 0);
  const remainingPurse = Number((selectedFranchise.purse).toFixed(2));
  const remainingSlots = selectedFranchise.totalSlots - squadPlayers.length;
  const avgRemainingPerSlot = remainingSlots > 0 ? remainingPurse / remainingSlots : 0;

  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Top Header & Franchise Switcher */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#CCFF00]/15 text-[#CCFF00] border border-[#CCFF00]/30">
                SQUAD OPERATIONS CENTER
              </span>
              <span className="text-xs font-mono text-slate-400">
                Mega Auction Roster
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
              Squad Management
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Inspect roster allocations, overseas depth, and purse efficiency across all franchises.
            </p>
          </div>

          {/* Franchise Selector Dropdown */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono uppercase text-slate-400 hidden sm:inline">
              Select Team:
            </span>
            <select
              value={selectedFranchiseId}
              onChange={(e) => setSelectedFranchiseId(e.target.value)}
              className="px-4 py-2.5 bg-[#101520] border border-[#1E2838] rounded-xl text-sm font-bold text-white focus:outline-none focus:border-[#CCFF00] cursor-pointer"
            >
              {INITIAL_FRANCHISES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.shortName})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Selected Franchise Summary Banner */}
        <div className="bg-[#101520] border border-[#1E2838] rounded-3xl p-6 sm:p-7 mb-8 relative overflow-hidden">
          <div
            className="absolute top-0 right-0 w-80 h-80 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20 opacity-20"
            style={{ backgroundColor: selectedFranchise.primaryColor }}
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
            <div className="flex items-center gap-4">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center font-black text-xl text-white shadow-xl"
                style={{ backgroundColor: selectedFranchise.primaryColor }}
              >
                {selectedFranchise.shortName}
              </div>
              <div>
                <h2 className="text-2xl sm:text-3xl font-black text-white uppercase">
                  {selectedFranchise.name}
                </h2>
                <p className="text-xs text-slate-400 italic mt-0.5">
                  &ldquo;{selectedFranchise.motto}&rdquo; • Home Ground: {selectedFranchise.homeGround}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link href="/auction/WARS26">
                <Button size="sm" variant="primary" leftIcon={<Gavel className="w-4 h-4 text-black" />}>
                  Go to Live Auction
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Financial Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard
            label="Remaining Purse"
            value={formatCrores(remainingPurse)}
            subValue="Available for future bids"
            accentColor="#CCFF00"
            icon={<Coins className="w-4 h-4" />}
          />
          <StatCard
            label="Total Spent"
            value={formatCrores(totalSpent)}
            subValue="6 Players Acquired"
            icon={<TrendingDown className="w-4 h-4" />}
          />
          <StatCard
            label="Roster Fill"
            value={`${squadPlayers.length} / ${selectedFranchise.totalSlots}`}
            subValue={`${remainingSlots} open roster slots`}
            icon={<Users className="w-4 h-4" />}
          />
          <StatCard
            label="Avg. Purse per Slot"
            value={formatCrores(avgRemainingPerSlot)}
            subValue="Maximum buying capacity"
            accentColor="#38BDF8"
            icon={<Sparkles className="w-4 h-4" />}
          />
        </div>

        {/* Squad Composition Bar */}
        <div className="mb-8">
          <SquadCompositionBar
            players={squadPlayers}
            totalSlots={selectedFranchise.totalSlots}
            maxOverseas={selectedFranchise.maxOverseas}
          />
        </div>

        {/* Squad Roster Table & Search */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-black text-white uppercase tracking-wide flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#CCFF00]" />
              <span>Drafted Player Roster</span>
            </h3>
            <span className="text-xs font-mono text-slate-400">
              {squadPlayers.length} Confirmed Signings
            </span>
          </div>

          <SquadRosterTable players={squadPlayers} />
        </div>
      </main>

      <Footer />
    </div>
  );
}
