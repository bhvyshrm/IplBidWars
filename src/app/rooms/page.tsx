'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { INITIAL_FRANCHISES } from '@/lib/mock-data';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';
import {
  createNewRoom,
  joinExistingRoom,
  DEMO_ROOM_CODES,
  RoomState,
} from '@/lib/room-store';
import {
  PlusCircle,
  Users,
  Copy,
  Check,
  Play,
  Shield,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Coins,
  Clock,
  AlertCircle,
  TrendingUp,
  Info,
} from 'lucide-react';

function RoomsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { playSound, unlockAudio } = useAudio();

  // Active Tab: 'create' | 'join'
  const initialTab = searchParams?.get('tab') === 'join' ? 'join' : 'create';
  const [activeTab, setActiveTab] = useState<'create' | 'join'>(initialTab);

  // --- Option A: Create Room Form State ---
  const [hostName, setHostName] = useState('AuctioneerPro');
  const [roomName, setRoomName] = useState('Premier Clash 2026');
  const [maxParticipants, setMaxParticipants] = useState<number>(10);
  const [purse, setPurse] = useState<number>(120); // Default ₹120 Cr
  const [minSquad, setMinSquad] = useState<number>(15); // Default 15
  const [maxSquad, setMaxSquad] = useState<number>(25); // Default 25
  const [auctionTimer, setAuctionTimer] = useState<number>(15); // Default 15 seconds
  const [bidIncrement, setBidIncrement] = useState<number>(0.5); // Default +₹50 L
  const [selectedFranchiseId, setSelectedFranchiseId] = useState<string>('blr-titans');

  // --- Option B: Join Room Form State ---
  const [joinCode, setJoinCode] = useState('');
  const [joinPlayerName, setJoinPlayerName] = useState('CricketStrategist');

  // Feedback State
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdRoom, setCreatedRoom] = useState<RoomState | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Sync tab with URL if changed
  useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam === 'join' || tabParam === 'create') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const handleTabChange = (tab: 'create' | 'join') => {
    playSound('button-click');
    setErrorMessage(null);
    setActiveTab(tab);
  };

  const handleHover = () => {
    playSound('button-hover');
  };

  // Franchise Selection
  const handleSelectFranchise = (id: string) => {
    playSound('selection');
    setSelectedFranchiseId(id);
  };

  const selectedFranchise =
    INITIAL_FRANCHISES.find((f) => f.id === selectedFranchiseId) || INITIAL_FRANCHISES[0];

  // Submit: Create Room
  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setErrorMessage(null);

    if (!roomName.trim()) {
      playSound('error');
      setErrorMessage('Please enter a tournament room name.');
      return;
    }
    if (!hostName.trim()) {
      playSound('error');
      setErrorMessage('Please enter your host manager name.');
      return;
    }
    if (minSquad >= maxSquad) {
      playSound('error');
      setErrorMessage('Maximum squad size must be strictly greater than minimum squad size.');
      return;
    }
    if (purse < 50 || purse > 300) {
      playSound('error');
      setErrorMessage('Virtual purse must be between ₹50 Cr and ₹300 Cr.');
      return;
    }

    const room = createNewRoom(
      {
        name: roomName.trim(),
        hostName: hostName.trim(),
        maxParticipants,
        purse,
        minSquad,
        maxSquad,
        timerSeconds: auctionTimer,
        bidIncrement,
      },
      selectedFranchiseId
    );

    playSound('room-created');
    setCreatedRoom(room);
  };

  // Submit: Join Room
  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setErrorMessage(null);

    const result = joinExistingRoom(joinCode, joinPlayerName);
    if (!result.success || !result.room) {
      playSound('error');
      setErrorMessage(result.error || 'Failed to join room.');
      return;
    }

    playSound('room-joined');
    router.push(`/lobby/${result.room.code}`);
  };

  const handleCopyCode = (code: string) => {
    playSound('button-click');
    if (typeof window !== 'undefined' && navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(() => {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      });
    } else {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleGoToLobby = (code: string) => {
    unlockAudio();
    playSound('button-click');
    router.push(`/lobby/${code}`);
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white select-none">
      {/* Stadium Environment Background */}
      <StadiumIllustration showCrowd={true} showPitch={true} />

      <TopNavigation />

      <main className="relative z-10 flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 w-full">
        {/* Navigation Breadcrumb & Disclaimer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <Link
            href="/"
            onClick={() => playSound('button-click')}
            onMouseEnter={handleHover}
            className="inline-flex items-center gap-1.5 text-xs font-game font-bold text-white/70 hover:text-[#B8F34A] transition-colors py-1.5 px-3 rounded-xl bg-[#071B35]/80 border border-white/15 w-fit"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>BACK TO HOME</span>
          </Link>

          {/* Prototype Banner */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#35C5E8]/10 border border-[#35C5E8]/30 text-[11px] font-game text-[#35C5E8]">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>LOCAL PROTOTYPE • Matches run in simulated browser sandbox</span>
          </div>
        </div>

        {/* Section Header */}
        <div className="text-center mb-6">
          <span className="font-game text-xs font-black tracking-widest text-[#B8F34A] uppercase">
            ARCADE MATCHMAKING
          </span>
          <h1 className="font-display text-4xl sm:text-5xl md:text-6xl text-white tracking-wide uppercase leading-none mt-1">
            CRICKET AUCTION ROOMS
          </h1>
          <p className="text-xs sm:text-sm text-white/70 max-w-lg mx-auto mt-2 font-medium">
            Create your custom auction house or join an active match with friends using a room code.
          </p>
        </div>

        {/* Mode Toggle Tabs (Create Room vs Join Room) */}
        <div className="max-w-md mx-auto grid grid-cols-2 gap-2 p-1.5 bg-[#071B35]/90 rounded-2xl border-2 border-white/15 mb-8 shadow-xl">
          <button
            type="button"
            onClick={() => handleTabChange('create')}
            onMouseEnter={handleHover}
            className={`py-2.5 px-4 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'create'
                ? 'bg-gradient-to-r from-[#B8F34A] to-[#90DF1E] text-[#071B35] shadow-[0_0_15px_rgba(184,243,74,0.4)]'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>CREATE ROOM</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('join')}
            onMouseEnter={handleHover}
            className={`py-2.5 px-4 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'join'
                ? 'bg-gradient-to-r from-[#35C5E8] to-[#15A2C5] text-[#071B35] shadow-[0_0_15px_rgba(53,197,232,0.4)]'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>JOIN ROOM</span>
          </button>
        </div>

        {/* Error Alert Box */}
        {errorMessage && (
          <div className="max-w-xl mx-auto mb-6 p-3.5 rounded-2xl bg-[#FF5D68]/20 border border-[#FF5D68]/50 text-[#FF5D68] text-xs font-game font-bold flex items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-[10px] uppercase font-mono underline hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 1: CREATE ROOM INTERFACE                             */}
        {/* ======================================================== */}
        {activeTab === 'create' && (
          <div className="game-card-elevated p-6 sm:p-8 border-2 border-[#B8F34A]/50 shadow-[0_20px_60px_rgba(0,0,0,0.85)] max-w-3xl mx-auto">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B8F34A] animate-ping" />
              <span className="font-game text-xs font-black text-[#B8F34A] uppercase tracking-wider">
                CUSTOM ROOM CONFIGURATION
              </span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide mb-1">
              HOST YOUR AUCTION BATTLE
            </h2>
            <p className="text-xs sm:text-sm text-[#35C5E8] font-medium mb-6">
              Configure virtual purse, squad parameters, and gavel countdown timer.
            </p>

            <form onSubmit={handleCreateSubmit} className="space-y-6">
              {/* Row 1: Player Name & Room Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5 tracking-wider">
                    YOUR HOST GAMERTAG
                  </label>
                  <input
                    type="text"
                    required
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                    placeholder="e.g. AuctioneerPro"
                    className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-4 py-2.5 font-game font-bold text-white text-sm focus:border-[#B8F34A] outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5 tracking-wider">
                    ROOM / TOURNAMENT NAME
                  </label>
                  <input
                    type="text"
                    required
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="e.g. Premier Clash 2026"
                    className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-4 py-2.5 font-game font-bold text-white text-sm focus:border-[#B8F34A] outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Row 2: Sliders & Settings Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Virtual Purse */}
                <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-[#FFC94A]" />
                      <span>VIRTUAL PURSE</span>
                    </span>
                    <span className="font-numbers font-black text-sm text-[#B8F34A]">
                      ₹{purse} Cr
                    </span>
                  </div>
                  <input
                    type="range"
                    min="60"
                    max="200"
                    step="10"
                    value={purse}
                    onChange={(e) => setPurse(Number(e.target.value))}
                    className="w-full accent-[#B8F34A] bg-white/10 h-2 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-game text-white/40 mt-1">
                    <span>₹60 Cr</span>
                    <span className="text-[#B8F34A] font-bold">DEFAULT: ₹120 Cr</span>
                    <span>₹200 Cr</span>
                  </div>
                </div>

                {/* Auction Timer */}
                <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#35C5E8]" />
                      <span>AUCTION TIMER</span>
                    </span>
                    <span className="font-numbers font-black text-sm text-[#35C5E8]">
                      {auctionTimer}s
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[10, 15, 20, 30].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          playSound('button-click');
                          setAuctionTimer(t);
                        }}
                        className={`py-1.5 rounded-xl font-game font-black text-xs uppercase border transition-all cursor-pointer ${
                          auctionTimer === t
                            ? 'bg-[#35C5E8] text-[#071B35] border-white shadow-[0_0_10px_rgba(53,197,232,0.4)]'
                            : 'bg-[#071B35] text-white/70 border-white/10 hover:border-white/30'
                        }`}
                      >
                        {t}s
                      </button>
                    ))}
                  </div>
                </div>

                {/* Squad Limits: Min 15, Max 25 */}
                <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-[#FF8138]" />
                      <span>SQUAD COMPOSITION</span>
                    </span>
                    <span className="font-numbers font-black text-xs text-[#FFC94A]">
                      {minSquad} – {maxSquad} Slots
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div>
                      <span className="block text-[10px] font-game text-white/50 mb-1">
                        MIN SQUAD
                      </span>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            playSound('button-click');
                            setMinSquad(Math.max(12, minSquad - 1));
                          }}
                          className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="font-numbers font-black text-sm text-white">
                          {minSquad}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playSound('button-click');
                            setMinSquad(Math.min(maxSquad - 1, minSquad + 1));
                          }}
                          className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div>
                      <span className="block text-[10px] font-game text-white/50 mb-1">
                        MAX SQUAD
                      </span>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            playSound('button-click');
                            setMaxSquad(Math.max(minSquad + 1, maxSquad - 1));
                          }}
                          className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="font-numbers font-black text-sm text-white">
                          {maxSquad}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playSound('button-click');
                            setMaxSquad(Math.min(30, maxSquad + 1));
                          }}
                          className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Maximum Participants (2–10) */}
                <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#35C5E8]" />
                      <span>MAX PARTICIPANTS</span>
                    </span>
                    <span className="font-numbers font-black text-xs text-[#35C5E8]">
                      {maxParticipants} Players (2–10)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="range"
                      min="2"
                      max="10"
                      step="1"
                      value={maxParticipants}
                      onChange={(e) => {
                        playSound('selection');
                        setMaxParticipants(Number(e.target.value));
                      }}
                      className="w-full accent-[#35C5E8] bg-white/10 h-2 rounded-lg cursor-pointer"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          playSound('button-click');
                          setMaxParticipants(Math.max(2, maxParticipants - 1));
                        }}
                        className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-6 text-center font-numbers font-black text-sm text-white">
                        {maxParticipants}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          playSound('button-click');
                          setMaxParticipants(Math.min(10, maxParticipants + 1));
                        }}
                        className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bid Increment */}
                <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-4 sm:col-span-2">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-[#B8F34A]" />
                      <span>BID INCREMENT</span>
                    </span>
                    <span className="font-numbers font-black text-xs text-[#B8F34A]">
                      +₹{bidIncrement >= 1 ? `${bidIncrement} Cr` : `${bidIncrement * 100} L`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: '+25 L', val: 0.25 },
                      { label: '+50 L (Default)', val: 0.5 },
                      { label: '+1.0 Cr', val: 1.0 },
                    ].map((inc) => (
                      <button
                        key={inc.val}
                        type="button"
                        onClick={() => {
                          playSound('selection');
                          setBidIncrement(inc.val);
                        }}
                        className={`py-2 rounded-xl font-game font-black text-xs uppercase border transition-all cursor-pointer ${
                          bidIncrement === inc.val
                            ? 'bg-[#B8F34A] text-[#071B35] border-white shadow-[0_0_10px_rgba(184,243,74,0.4)]'
                            : 'bg-[#071B35] text-white/70 border-white/10 hover:border-white/30'
                        }`}
                      >
                        {inc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Franchise Selection (Pick Your Team) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="font-game text-xs font-black uppercase text-white/90 tracking-wider">
                    CLAIM YOUR HOST FRANCHISE (10 AVAILABLE)
                  </label>
                  <span className="font-game text-xs font-black text-[#B8F34A]">
                    SELECTED: {selectedFranchise.name}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 max-h-48 overflow-y-auto p-1.5 bg-[#071B35]/80 rounded-2xl border border-white/15">
                  {INITIAL_FRANCHISES.map((f) => {
                    const isSelected = f.id === selectedFranchiseId;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => handleSelectFranchise(f.id)}
                        onMouseEnter={handleHover}
                        className={`p-2.5 rounded-xl border-2 transition-all flex flex-col items-center text-center cursor-pointer relative ${
                          isSelected
                            ? 'border-[#B8F34A] bg-[#B8F34A]/15 shadow-[0_0_15px_rgba(184,243,74,0.3)] scale-[1.02]'
                            : 'border-white/10 hover:border-white/30 bg-[#071B35]'
                        }`}
                      >
                        <FranchiseBadge
                          shortName={f.shortName}
                          primaryColor={f.primaryColor}
                          secondaryColor={f.secondaryColor}
                          size="sm"
                          isActive={isSelected}
                        />
                        <span className="font-game font-black text-[11px] text-white mt-1.5 truncate max-w-full">
                          {f.shortName}
                        </span>
                        <span className="font-numbers text-[9px] text-[#35C5E8]">
                          {formatCrores(purse)}
                        </span>
                        {isSelected && (
                          <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#B8F34A] text-[#071B35] flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Submit Button */}
              <button
                type="submit"
                onMouseEnter={handleHover}
                className="arcade-btn arcade-btn-green w-full py-4 text-base sm:text-lg flex items-center justify-center gap-3 tracking-wider shadow-[0_6px_0_#5E9911,0_15px_30px_rgba(184,243,74,0.4)] cursor-pointer"
              >
                <PlusCircle className="w-5 h-5 text-[#071B35]" />
                <span>CREATE TOURNAMENT ROOM & ENTER LOBBY</span>
                <ArrowRight className="w-5 h-5 text-[#071B35]" />
              </button>
            </form>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: JOIN ROOM INTERFACE                               */}
        {/* ======================================================== */}
        {activeTab === 'join' && (
          <div className="game-card-elevated p-6 sm:p-8 border-2 border-[#35C5E8]/50 shadow-[0_20px_60px_rgba(0,0,0,0.85)] max-w-xl mx-auto">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#35C5E8] animate-ping" />
              <span className="font-game text-xs font-black text-[#35C5E8] uppercase tracking-wider">
                JOIN EXISTING MATCH
              </span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide mb-1">
              ENTER ROOM CODE
            </h2>
            <p className="text-xs sm:text-sm text-white/70 font-medium mb-6">
              Type the 6–7 digit code shared by your tournament host or pick an active demo match.
            </p>

            <form onSubmit={handleJoinSubmit} className="space-y-5">
              <div>
                <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5 tracking-wider">
                  YOUR PLAYER MANAGER NAME
                </label>
                <input
                  type="text"
                  required
                  value={joinPlayerName}
                  onChange={(e) => setJoinPlayerName(e.target.value)}
                  placeholder="Enter manager name"
                  className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-4 py-2.5 font-game font-bold text-white text-sm focus:border-[#35C5E8] outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5 tracking-wider">
                  ROOM CODE
                </label>
                <input
                  type="text"
                  required
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. BID2026"
                  className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-4 py-3 font-numbers font-black text-2xl text-[#FFC94A] tracking-widest uppercase focus:border-[#FFC94A] outline-none transition-colors text-center"
                />
              </div>

              {/* Demo Room Support Chips */}
              <div>
                <span className="block text-[10px] font-game font-bold uppercase text-white/50 mb-2">
                  CLICK TO QUICK-LOAD ACTIVE DEMO ROOMS:
                </span>
                <div className="flex flex-wrap gap-2">
                  {DEMO_ROOM_CODES.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        playSound('button-click');
                        setJoinCode(code);
                      }}
                      onMouseEnter={handleHover}
                      className="px-3 py-1.5 rounded-xl bg-[#071B35] border border-white/15 hover:border-[#35C5E8] text-xs font-numbers font-bold text-[#35C5E8] transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>#{code}</span>
                      <span className="text-[10px] text-white/40 font-game">
                        {code === 'BID2026' ? 'Mega' : code === 'WARS26' ? 'Clash' : 'Blitz'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Button: Join Room */}
              <button
                type="submit"
                onMouseEnter={handleHover}
                className="arcade-btn arcade-btn-orange w-full py-4 text-base sm:text-lg flex items-center justify-center gap-3 tracking-wider shadow-[0_6px_0_#A85108,0_15px_30px_rgba(255,129,56,0.4)] cursor-pointer mt-4"
              >
                <Users className="w-5 h-5 text-[#071B35]" />
                <span>JOIN TOURNAMENT LOBBY</span>
                <ArrowRight className="w-5 h-5 text-[#071B35]" />
              </button>
            </form>
          </div>
        )}

        {/* ======================================================== */}
        {/* ROOM CREATED CONFIRMATION MODAL                          */}
        {/* ======================================================== */}
        {createdRoom && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071B35]/90 backdrop-blur-md animate-in fade-in duration-200">
            <div className="relative w-full max-w-lg game-card-elevated p-6 sm:p-8 text-center border-4 border-[#B8F34A] shadow-[0_20px_80px_rgba(184,243,74,0.4)] z-10 flex flex-col items-center">
              <div className="w-16 h-16 rounded-2xl bg-[#B8F34A]/20 border-2 border-[#B8F34A] flex items-center justify-center mb-3 text-[#B8F34A] animate-bounce">
                <Sparkles className="w-8 h-8" />
              </div>

              <span className="font-game text-xs font-black tracking-widest text-[#B8F34A] uppercase">
                ROOM CREATED SUCCESSFULLY!
              </span>
              <h3 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide mt-1 mb-2">
                {createdRoom.settings.name}
              </h3>
              <p className="text-xs text-white/70 max-w-sm mb-5">
                Share this unique room code with your friends so they can join your cricket auction lobby.
              </p>

              {/* Big Copyable Code Card */}
              <div className="w-full bg-[#071B35] border-2 border-dashed border-[#FFC94A] rounded-2xl p-4 flex items-center justify-between gap-3 mb-6">
                <div className="text-left">
                  <span className="text-[10px] font-game text-white/50 uppercase block">
                    ROOM INVITATION CODE
                  </span>
                  <span className="font-numbers font-black text-2xl sm:text-3xl text-[#FFC94A] tracking-widest">
                    #{createdRoom.code}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCode(createdRoom.code)}
                  className={`arcade-btn px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer ${
                    copiedCode ? 'arcade-btn-green' : 'arcade-btn-dark border-white/30'
                  }`}
                >
                  {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedCode ? 'COPIED!' : 'COPY CODE'}</span>
                </button>
              </div>

              {/* Action to proceed to Lobby */}
              <button
                type="button"
                onClick={() => handleGoToLobby(createdRoom.code)}
                className="arcade-btn arcade-btn-green w-full py-4 text-base sm:text-lg flex items-center justify-center gap-2 tracking-wider shadow-[0_6px_0_#5E9911,0_15px_30px_rgba(184,243,74,0.4)] cursor-pointer"
              >
                <Play className="w-5 h-5 text-[#071B35]" />
                <span>STEP INTO LOBBY ARENA</span>
                <ArrowRight className="w-5 h-5 text-[#071B35]" />
              </button>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function RoomsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#101C32]" />}>
      <RoomsContent />
    </Suspense>
  );
}
