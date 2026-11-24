'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { FranchiseCard } from '@/components/franchise/FranchiseCard';
import { INITIAL_FRANCHISES, DEFAULT_DEMO_ROOM, MOCK_PARTICIPANTS } from '@/lib/mock-data';
import { Franchise } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';
import {
  Users,
  Copy,
  Check,
  Play,
  Shield,
  Settings,
  Crown,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';

export default function WaitingLobbyPage() {
  const params = useParams();
  const roomId = (params?.roomId as string) || 'BID2026';

  const { playSound } = useAudio();
  const [copied, setCopied] = useState(false);
  const participants = MOCK_PARTICIPANTS;
  const [franchises, setFranchises] = useState<Franchise[]>(INITIAL_FRANCHISES);
  const [selectedFranchiseId, setSelectedFranchiseId] = useState<string>('blr-titans');
  const [isReady, setIsReady] = useState(true);
  const [activeTab, setActiveTab] = useState<'lobby' | 'franchises'>('lobby');

  const copyCode = () => {
    playSound('button-click');
    navigator.clipboard?.writeText(roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSelectFranchise = (franchise: Franchise) => {
    if (franchise.claimedBy && franchise.claimedBy !== 'AuctioneerPro (You)') {
      playSound('error');
      return;
    }

    playSound('selection');
    setSelectedFranchiseId(franchise.id);
    setFranchises((prev) =>
      prev.map((f) => {
        if (f.id === franchise.id) {
          return { ...f, claimedBy: 'AuctioneerPro (You)' };
        }
        if (f.claimedBy === 'AuctioneerPro (You)') {
          return { ...f, claimedBy: undefined };
        }
        return f;
      })
    );
  };

  const selectedFranchise = franchises.find((f) => f.id === selectedFranchiseId);

  return (
    <div className="min-h-screen flex flex-col stadium-bg text-[#F8FAFC]">
      <TopNavigation />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Back navigation */}
        <div className="mb-6">
          <Link
            href="/rooms"
            className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#929BAA] hover:text-[#C7F36B] transition-colors py-1 px-2.5 rounded-lg bg-[#141821] border border-[#242D3D]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>BACK TO ROOMS LOBBY</span>
          </Link>
        </div>

        {/* Lobby Header */}
        <div className="bg-[#141821] border border-[#242D3D] rounded-3xl p-6 sm:p-8 mb-8 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30 animate-pulse flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#C7F36B]" />
                  MULTIPLAYER LOBBY OPEN
                </span>
                <span className="text-xs font-mono text-[#929BAA]">
                  {participants.filter((p) => p.isReady).length}/{participants.length} Managers Ready
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-[#F8FAFC] uppercase tracking-tight">
                {DEFAULT_DEMO_ROOM.name}
              </h1>
              <p className="text-xs sm:text-sm text-[#929BAA] mt-1">
                Hosted by <strong className="text-[#F8FAFC]">AuctioneerPro</strong> • Mega Auction (10 Teams)
              </p>
            </div>

            {/* Room Code Card & Start CTA */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Copy Code Box */}
              <div className="bg-[#090B10] border border-[#242D3D] rounded-2xl px-4 py-2.5 flex items-center gap-3">
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#929BAA] block">Room Code</span>
                  <span className="font-mono font-black text-lg text-[#C7F36B] tracking-widest">
                    {roomId}
                  </span>
                </div>
                <button
                  onClick={copyCode}
                  className="p-2 rounded-xl bg-[#1C2330] border border-[#242D3D] hover:border-[#C7F36B] text-[#929BAA] hover:text-[#F8FAFC] transition-all cursor-pointer"
                  title="Copy room code to clipboard"
                >
                  {copied ? <Check className="w-4 h-4 text-[#C7F36B]" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              {/* Start Auction Button */}
              <Link href="/auction/demo">
                <Button size="lg" variant="primary" leftIcon={<Play className="w-5 h-5 text-[#090B10]" />}>
                  Start Live Auction
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex items-center gap-2 mb-6 border-b border-[#242D3D] pb-3">
          <button
            onClick={() => setActiveTab('lobby')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'lobby'
                ? 'bg-[#C7F36B] text-[#090B10]'
                : 'text-[#929BAA] hover:text-[#F8FAFC] bg-transparent'
            }`}
          >
            Lobby & Participants
          </button>
          <button
            onClick={() => setActiveTab('franchises')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'franchises'
                ? 'bg-[#C7F36B] text-[#090B10]'
                : 'text-[#929BAA] hover:text-[#F8FAFC] bg-transparent'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Select Franchise ({franchises.filter((f) => !f.claimedBy).length} Available)</span>
          </button>
        </div>

        {/* Tab 1: Lobby Overview */}
        {activeTab === 'lobby' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Left 2 Cols: Participants Grid */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-[#F8FAFC] uppercase tracking-wide flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#C7F36B]" />
                  <span>Connected Managers ({participants.length}/10)</span>
                </h2>
                <span className="text-xs text-[#929BAA] font-mono">Simulated Sync</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {participants.map((p) => {
                  const assignedFranchise = franchises.find((f) => f.id === p.franchiseId);

                  return (
                    <div
                      key={p.id}
                      className="bg-[#141821] border border-[#242D3D] rounded-2xl p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative">
                          <div className="w-10 h-10 rounded-xl bg-[#090B10] border border-[#242D3D] flex items-center justify-center font-bold text-[#F8FAFC] text-sm">
                            {p.username.charAt(0)}
                          </div>
                          <span
                            className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-[#141821] ${
                              p.isOnline ? 'bg-[#C7F36B]' : 'bg-slate-600'
                            }`}
                          />
                        </div>

                        <div className="truncate">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-[#F8FAFC] text-sm truncate">{p.username}</span>
                            {p.isHost && (
                              <span title="Room Host">
                                <Crown className="w-3.5 h-3.5 text-[#F5C451] shrink-0" />
                              </span>
                            )}
                          </div>

                          {assignedFranchise ? (
                            <span className="text-xs text-[#929BAA] flex items-center gap-1 mt-0.5">
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: assignedFranchise.primaryColor }}
                              />
                              <span className="truncate">{assignedFranchise.name}</span>
                            </span>
                          ) : (
                            <span className="text-xs text-[#929BAA] italic mt-0.5 block">
                              Choosing Franchise...
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Ready Badge */}
                      <div className="text-right shrink-0">
                        {p.isReady ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30">
                            <Check className="w-3 h-3" />
                            READY
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#FF9F43]/15 text-[#FF9F43] border border-[#FF9F43]/30">
                            CHOOSING
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-[#929BAA] block mt-1">
                          {p.pingMs}ms
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Selected Franchise Status & Rules */}
            <div className="space-y-6">
              <div className="bg-[#141821] border border-[#C7F36B]/40 rounded-2xl p-5 shadow-[0_0_30px_rgba(199,243,107,0.1)]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#C7F36B]">
                    YOUR SELECTED FRANCHISE
                  </span>
                  <button
                    onClick={() => setActiveTab('franchises')}
                    className="text-xs text-[#C7F36B] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Change</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>

                {selectedFranchise ? (
                  <div>
                    <div className="flex items-center gap-3 mb-3">
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center font-black text-sm text-white"
                        style={{ backgroundColor: selectedFranchise.primaryColor }}
                      >
                        {selectedFranchise.shortName}
                      </div>
                      <div>
                        <h3 className="font-extrabold text-[#F8FAFC] text-base">
                          {selectedFranchise.name}
                        </h3>
                        <p className="text-xs text-[#929BAA]">
                          Purse: <strong className="text-[#C7F36B] font-mono">{formatCrores(selectedFranchise.purse)}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="bg-[#090B10] p-3 rounded-xl border border-[#242D3D] text-xs text-[#929BAA] space-y-1 mb-4">
                      <div className="flex justify-between">
                        <span>Squad Capacity:</span>
                        <span className="text-[#F8FAFC] font-mono">{selectedFranchise.totalSlots} Players</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Overseas Max:</span>
                        <span className="text-sky-400 font-mono">{selectedFranchise.maxOverseas} Overseas</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Home Ground:</span>
                        <span className="text-[#F8FAFC] truncate max-w-[140px]">{selectedFranchise.homeGround}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#929BAA] mb-4">No franchise selected yet.</p>
                )}

                <Button
                  fullWidth
                  variant={isReady ? 'primary' : 'outline'}
                  size="md"
                  onClick={() => setIsReady(!isReady)}
                >
                  {isReady ? '✓ You Are Ready to Bid' : 'Click to Set Ready'}
                </Button>
              </div>

              {/* Tournament Rules Summary */}
              <div className="bg-[#141821] border border-[#242D3D] rounded-2xl p-5">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#F8FAFC] mb-3 flex items-center gap-1.5">
                  <Settings className="w-3.5 h-3.5 text-[#929BAA]" />
                  <span>Auction Tournament Rules</span>
                </h3>

                <div className="space-y-2 text-xs divide-y divide-[#242D3D]">
                  <div className="pt-2 flex justify-between">
                    <span className="text-[#929BAA]">Starting Budget:</span>
                    <span className="font-mono font-bold text-[#C7F36B]">₹120.00 Cr</span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-[#929BAA]">Hammer Clock:</span>
                    <span className="font-mono text-[#FF9F43]">15s per Bid</span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-[#929BAA]">Squad Target:</span>
                    <span className="font-mono text-[#F8FAFC]">18 - 25 Players</span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-[#929BAA]">Total Players in Pool:</span>
                    <span className="font-mono text-[#F8FAFC]">24 Marquee Players</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Dedicated Franchise Selection Grid */}
        {activeTab === 'franchises' && (
          <div>
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#F8FAFC] uppercase tracking-tight">
                  Select Your Franchise Identity
                </h2>
                <p className="text-xs text-[#929BAA] mt-1">
                  10 unique cricket clubs with custom identities, logos, and stadiums.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setActiveTab('lobby')}>
                Back to Lobby Overview
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {franchises.map((f) => {
                const isClaimedByOther = !!f.claimedBy && f.claimedBy !== 'AuctioneerPro (You)';
                const claimedByCurrentUser = f.claimedBy === 'AuctioneerPro (You)';
                const isSelected = f.id === selectedFranchiseId;

                return (
                  <FranchiseCard
                    key={f.id}
                    franchise={f}
                    isSelected={isSelected}
                    isClaimedByOther={isClaimedByOther}
                    claimedByCurrentUser={claimedByCurrentUser}
                    onSelect={handleSelectFranchise}
                  />
                );
              })}
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
