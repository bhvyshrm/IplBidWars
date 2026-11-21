'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import {
  Lock,
  Globe,
  AlertCircle,
  ArrowRight,
  Settings,
} from 'lucide-react';
import { formatCrores } from '@/lib/utils';

export default function CreateRoomPage() {
  const router = useRouter();

  // Form State
  const [roomName, setRoomName] = useState('Premier Clash 2026');
  const [hostUsername, setHostUsername] = useState('AuctioneerPro');
  const [maxParticipants, setMaxParticipants] = useState<number>(10);
  const [auctionType, setAuctionType] = useState<'Mega Auction' | 'Standard Draft' | 'Mini Auction'>('Mega Auction');
  const [purseAmount, setPurseAmount] = useState<number>(100);
  const [minSquad, setMinSquad] = useState<number>(18);
  const [maxSquad, setMaxSquad] = useState<number>(25);
  const [maxOverseas, setMaxOverseas] = useState<number>(8);
  const [timerSeconds, setTimerSeconds] = useState<number>(15);
  const [privacy, setPrivacy] = useState<'Private' | 'Public'>('Private');

  // Validation & Loading
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Handle Preset Changes
  const handleTypeChange = (type: 'Mega Auction' | 'Standard Draft' | 'Mini Auction') => {
    setAuctionType(type);
    if (type === 'Mega Auction') {
      setPurseAmount(120);
      setMinSquad(18);
      setMaxSquad(25);
    } else if (type === 'Standard Draft') {
      setPurseAmount(100);
      setMinSquad(18);
      setMaxSquad(22);
    } else if (type === 'Mini Auction') {
      setPurseAmount(50);
      setMinSquad(15);
      setMaxSquad(20);
    }
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!roomName.trim()) {
      setError('Please provide an auction room name.');
      return;
    }
    if (!hostUsername.trim()) {
      setError('Please provide a host username.');
      return;
    }
    if (minSquad >= maxSquad) {
      setError('Maximum squad size must be greater than minimum squad size.');
      return;
    }

    setIsSubmitting(true);
    // Simulate room generation with mock code
    setTimeout(() => {
      router.push('/lobby/WARS26');
    }, 600);
  };

  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Header */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#131924] border border-[#1E2838] text-xs font-mono text-[#CCFF00] mb-2">
            <Settings className="w-3.5 h-3.5" />
            <span>ROOM SETUP ENGINE</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
            Create Auction Room
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-xl">
            Configure your tournament purse, timer thresholds, and squad regulations. Invite up to 10 friends via private code.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleCreateRoom} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Settings Form (2 Cols) */}
          <div className="lg:col-span-2 space-y-6">
            {/* General Settings Card */}
            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="text-sm font-mono font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2 pb-2 border-b border-[#1E2838]">
                <span>1. Room Identity</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                    Room Name
                  </label>
                  <input
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    required
                    className="w-full px-4 py-2.5 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm text-white focus:outline-none focus:border-[#CCFF00]"
                    placeholder="e.g. Grand Auction League 2026"
                  />
                </div>

                <div>
                  <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                    Host Display Name
                  </label>
                  <input
                    type="text"
                    value={hostUsername}
                    onChange={(e) => setHostUsername(e.target.value)}
                    required
                    className="w-full px-4 py-2.5 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm text-white focus:outline-none focus:border-[#CCFF00]"
                    placeholder="e.g. AuctioneerPro"
                  />
                </div>
              </div>

              {/* Auction Type Selector */}
              <div>
                <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                  Auction Preset Format
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Mega Auction', 'Standard Draft', 'Mini Auction'] as const).map((type) => (
                    <button
                      type="button"
                      key={type}
                      onClick={() => handleTypeChange(type)}
                      className={`p-3 rounded-xl border text-xs font-bold text-center transition-all cursor-pointer ${
                        auctionType === type
                          ? 'bg-[#182313] border-[#CCFF00] text-[#CCFF00] shadow-[0_0_15px_rgba(204,255,0,0.15)]'
                          : 'bg-[#0A0E15] border-[#1E2838] text-slate-300 hover:border-[#2A384E]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Financial & Squad Rules Card */}
            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="text-sm font-mono font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2 pb-2 border-b border-[#1E2838]">
                <span>2. Purse & Squad Limits</span>
              </h2>

              {/* Starting Purse */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-mono uppercase text-slate-400">Starting Franchise Purse</span>
                  <span className="font-mono font-black text-[#CCFF00] text-sm">
                    {formatCrores(purseAmount)}
                  </span>
                </div>
                <input
                  type="range"
                  min="40"
                  max="150"
                  step="5"
                  value={purseAmount}
                  onChange={(e) => setPurseAmount(Number(e.target.value))}
                  className="w-full accent-[#CCFF00] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-1">
                  <span>₹40 Cr (Mini)</span>
                  <span>₹100 Cr (Standard)</span>
                  <span>₹120 Cr (Mega)</span>
                  <span>₹150 Cr (High-Roller)</span>
                </div>
              </div>

              {/* Squad size limits */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                    Min Squad Size
                  </label>
                  <input
                    type="number"
                    min="12"
                    max="20"
                    value={minSquad}
                    onChange={(e) => setMinSquad(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm text-white font-mono focus:outline-none focus:border-[#CCFF00]"
                  />
                </div>

                <div>
                  <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                    Max Squad Size
                  </label>
                  <input
                    type="number"
                    min="18"
                    max="28"
                    value={maxSquad}
                    onChange={(e) => setMaxSquad(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm text-white font-mono focus:outline-none focus:border-[#CCFF00]"
                  />
                </div>

                <div>
                  <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                    Max Overseas Cap
                  </label>
                  <input
                    type="number"
                    min="4"
                    max="8"
                    value={maxOverseas}
                    onChange={(e) => setMaxOverseas(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm text-white font-mono focus:outline-none focus:border-[#CCFF00]"
                  />
                </div>
              </div>
            </div>

            {/* Auction Engine Timing & Privacy */}
            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="text-sm font-mono font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2 pb-2 border-b border-[#1E2838]">
                <span>3. Auction Dynamics</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Timer */}
                <div>
                  <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                    Hammer Timer per Bid
                  </label>
                  <select
                    value={timerSeconds}
                    onChange={(e) => setTimerSeconds(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm text-white font-mono focus:outline-none focus:border-[#CCFF00] cursor-pointer"
                  >
                    <option value={10}>10 Seconds (Rapid Blitz)</option>
                    <option value={15}>15 Seconds (Tournament Standard)</option>
                    <option value={20}>20 Seconds (Relaxed Strategy)</option>
                    <option value={30}>30 Seconds (Beginner Friendly)</option>
                  </select>
                </div>

                {/* Max participants */}
                <div>
                  <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                    Max Participating Franchises
                  </label>
                  <select
                    value={maxParticipants}
                    onChange={(e) => setMaxParticipants(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm text-white font-mono focus:outline-none focus:border-[#CCFF00] cursor-pointer"
                  >
                    <option value={4}>4 Teams</option>
                    <option value={6}>6 Teams</option>
                    <option value={8}>8 Teams</option>
                    <option value={10}>10 Teams (Full League)</option>
                  </select>
                </div>
              </div>

              {/* Privacy Setting */}
              <div>
                <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                  Room Visibility
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPrivacy('Private')}
                    className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      privacy === 'Private'
                        ? 'bg-[#182313] border-[#CCFF00] text-[#CCFF00]'
                        : 'bg-[#0A0E15] border-[#1E2838] text-slate-400'
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                    <span>Private Room (Code Required)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPrivacy('Public')}
                    className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      privacy === 'Public'
                        ? 'bg-[#182313] border-[#CCFF00] text-[#CCFF00]'
                        : 'bg-[#0A0E15] border-[#1E2838] text-slate-400'
                    }`}
                  >
                    <Globe className="w-4 h-4" />
                    <span>Public Matchmaking</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Summary Preview Card */}
          <div className="space-y-4">
            <div className="bg-[#101520] border border-[#CCFF00]/40 rounded-2xl p-5 sticky top-20 shadow-[0_0_30px_rgba(204,255,0,0.1)]">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#CCFF00] mb-3">
                Live Configuration Summary
              </h3>

              <div className="space-y-3 text-xs mb-6 divide-y divide-[#1E2838]">
                <div className="pt-2 flex justify-between">
                  <span className="text-slate-400">Room Name:</span>
                  <span className="font-bold text-white truncate max-w-[150px]">{roomName}</span>
                </div>
                <div className="pt-2 flex justify-between">
                  <span className="text-slate-400">Host:</span>
                  <span className="font-bold text-white">{hostUsername}</span>
                </div>
                <div className="pt-2 flex justify-between">
                  <span className="text-slate-400">Format:</span>
                  <span className="font-bold text-slate-200">{auctionType}</span>
                </div>
                <div className="pt-2 flex justify-between">
                  <span className="text-slate-400">Starting Purse:</span>
                  <span className="font-mono font-bold text-[#CCFF00]">{formatCrores(purseAmount)}</span>
                </div>
                <div className="pt-2 flex justify-between">
                  <span className="text-slate-400">Squad Target:</span>
                  <span className="font-mono text-slate-200">{minSquad} - {maxSquad} Players</span>
                </div>
                <div className="pt-2 flex justify-between">
                  <span className="text-slate-400">Overseas Limit:</span>
                  <span className="font-mono text-sky-400">{maxOverseas} Max</span>
                </div>
                <div className="pt-2 flex justify-between">
                  <span className="text-slate-400">Hammer Clock:</span>
                  <span className="font-mono text-amber-400">{timerSeconds} Seconds</span>
                </div>
                <div className="pt-2 flex justify-between">
                  <span className="text-slate-400">Franchises:</span>
                  <span className="font-mono text-slate-200">{maxParticipants} Slots</span>
                </div>
              </div>

              <Button
                fullWidth
                size="lg"
                variant="primary"
                type="submit"
                disabled={isSubmitting}
                rightIcon={<ArrowRight className="w-5 h-5 text-black" />}
              >
                {isSubmitting ? 'Creating Room...' : 'Confirm & Enter Lobby'}
              </Button>

              <p className="text-[10px] text-slate-500 text-center mt-3">
                Generates a simulated room code and initializes local game state.
              </p>
            </div>
          </div>
        </form>
      </main>

      <Footer />
    </div>
  );
}
