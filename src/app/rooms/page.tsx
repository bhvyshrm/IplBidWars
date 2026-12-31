'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AudioControlPill } from '@/components/audio/AudioControlPill';
import { getSavedManagerProfile } from '@/components/game/ProfileSettingsModal';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { FRANCHISE_CATALOG, getFranchiseById } from '@/lib/franchises';
import {
  DEFAULT_MAX_SQUAD_SIZE,
  DEFAULT_TIMER_SECONDS,
  INITIAL_PURSE_CRORES,
} from '@/lib/auction-rules';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';
import { createRoomApi, joinRoomApi } from '@/lib/api/rooms-client';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';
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
  Radio,
  Loader2,
} from 'lucide-react';

function RoomsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { playSound, unlockAudio } = useAudio();

  const initialTab = searchParams?.get('tab') === 'join' ? 'join' : 'create';
  const initialCode = (searchParams?.get('code') || '').toUpperCase();

  const [activeTab, setActiveTab] = useState<'create' | 'join'>(initialTab);

  // Create Room Form State
  const [hostName, setHostName] = useState('');
  const [roomName, setRoomName] = useState('Premier Clash 2026');
  const [maxParticipants, setMaxParticipants] = useState<number>(10);
  const purse = INITIAL_PURSE_CRORES;
  const [minSquad, setMinSquad] = useState<number>(15);
  const [maxSquad, setMaxSquad] = useState<number>(25);
  const [auctionTimer, setAuctionTimer] = useState<number>(DEFAULT_TIMER_SECONDS);
  const bidIncrement = 0.1;
  const [selectedFranchiseId, setSelectedFranchiseId] = useState<string>('');

  // Join Room Form State
  const [joinCode, setJoinCode] = useState(initialCode);
  const [joinPlayerName, setJoinPlayerName] = useState('');

  // Async & Feedback State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdRoom, setCreatedRoom] = useState<PublicRoomSnapshot | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    const profile = getSavedManagerProfile();
    if (profile.managerName && profile.managerName !== 'Captain') {
      setHostName((prev) => prev || profile.managerName);
      setJoinPlayerName((prev) => prev || profile.managerName);
    }
    const tabParam = searchParams?.get('tab');
    if (tabParam === 'join' || tabParam === 'create') {
      setActiveTab(tabParam);
    }
    const codeParam = searchParams?.get('code');
    if (codeParam) {
      setJoinCode(codeParam.toUpperCase());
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

  const handleSelectFranchise = (id: string) => {
    playSound('selection');
    setSelectedFranchiseId(id);
  };

  const selectedFranchise = getFranchiseById(selectedFranchiseId);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    unlockAudio();
    setErrorMessage(null);

    const trimmedRoom = roomName.trim();
    const trimmedHost = hostName.trim();

    if (trimmedHost.length < 2) {
      playSound('error');
      setErrorMessage('Host manager name must be at least 2 characters.');
      return;
    }
    if (trimmedRoom.length < 2) {
      playSound('error');
      setErrorMessage('Room name must be at least 2 characters.');
      return;
    }
    if (minSquad >= maxSquad) {
      playSound('error');
      setErrorMessage('Maximum squad size must be strictly greater than minimum squad size.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await createRoomApi({
        hostName: trimmedHost,
        roomName: trimmedRoom,
        maxParticipants,
        purse,
        minSquad,
        maxSquad,
        timerSeconds: auctionTimer,
        bidIncrement,
        ...(selectedFranchiseId ? { franchiseId: selectedFranchiseId } : {}),
      });

      playSound('room-created');
      setCreatedRoom(response.room);
    } catch (err) {
      playSound('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to create auction room.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    unlockAudio();
    setErrorMessage(null);

    const trimmedCode = joinCode.trim().toUpperCase().replace(/^#/, '');
    const trimmedName = joinPlayerName.trim();

    if (trimmedName.length < 2) {
      playSound('error');
      setErrorMessage('Manager name must be at least 2 characters.');
      return;
    }
    if (trimmedCode.length < 4) {
      playSound('error');
      setErrorMessage('Please enter a valid room code.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await joinRoomApi({
        code: trimmedCode,
        displayName: trimmedName,
      });

      playSound('room-joined');
      router.push(`/lobby/${response.room.code}`);
    } catch (err) {
      playSound('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to join room.'
      );
    } finally {
      setIsSubmitting(false);
    }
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
    <div className="relative min-h-[100dvh] flex flex-col justify-between bg-[#0B172B] text-white select-none overflow-x-hidden">
      <StadiumIllustration showCrowd={true} showPitch={true} />

      {/* Mobile-First Header */}
      <header className="relative z-20 pt-[max(0.5rem,env(safe-area-inset-top))] px-3.5 sm:px-6 pb-2.5 flex items-center justify-between gap-2 border-b border-white/10 bg-[#071B35]/90 backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/"
            onClick={() => playSound('button-click')}
            onMouseEnter={handleHover}
            className="w-9 h-9 sm:w-auto sm:px-3 rounded-xl bg-[#10223E] border border-white/20 hover:border-[#35C5E8] flex items-center justify-center gap-1.5 text-xs font-game font-bold text-white/90 shrink-0"
            aria-label="Back to Home"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">HOME</span>
          </Link>
          <div className="flex items-center gap-1.5 min-w-0">
            <Users className="w-4 h-4 text-[#35C5E8] shrink-0" />
            <span className="font-display text-xl sm:text-2xl uppercase tracking-wide leading-none truncate">
              PLAY WITH FRIENDS
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="sm:hidden">
            <AudioControlPill compact hideSettingsButton />
          </div>
          <div className="hidden sm:block">
            <AudioControlPill compact />
          </div>
          <Link
            href="/single-player"
            onClick={() => playSound('button-click')}
            className="hidden sm:flex arcade-btn arcade-btn-dark px-3 py-1.5 text-xs"
          >
            SOLO VS AI
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-4xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 w-full">
        {/* Section Header */}
        <div className="text-center mb-4 sm:mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#B8F34A]/10 border border-[#B8F34A]/30 text-[11px] font-game text-[#B8F34A] mb-2">
            <Radio className="w-3.5 h-3.5 shrink-0 animate-pulse" />
            <span>LIVE MULTIPLAYER AUCTION</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl text-white tracking-wide uppercase leading-none">
            CREATE OR JOIN ROOM
          </h1>
          <p className="text-xs sm:text-sm text-white/70 max-w-md mx-auto mt-1 font-medium">
            Host a private room or enter a room code to join friends.
          </p>
        </div>

        {/* Mode Toggle Tabs */}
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
          <div
            role="alert"
            className="max-w-xl mx-auto mb-6 p-3.5 rounded-2xl bg-[#FF5D68]/20 border border-[#FF5D68]/50 text-[#FF5D68] text-xs font-game font-bold flex items-center justify-between gap-3 animate-in fade-in"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-[10px] uppercase font-mono underline hover:text-white cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: CREATE ROOM INTERFACE */}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5 tracking-wider">
                    YOUR USERNAME (HOST)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={30}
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
                    minLength={2}
                    maxLength={60}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="e.g. Premier Clash 2026"
                    className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-4 py-2.5 font-game font-bold text-white text-sm focus:border-[#B8F34A] outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Virtual Purse (Official ₹100 Cr Per Team) */}
                <div className="bg-[#071B35]/80 border border-[#B8F34A]/30 rounded-2xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-[#FFC94A]" />
                      <span>STARTING PURSE</span>
                    </span>
                    <span className="font-numbers font-black text-base text-[#B8F34A]">
                      ₹{purse} Cr
                    </span>
                  </div>
                  <p className="text-[11px] font-game text-white/65 leading-snug">
                    Official IPL Auction Purse: Every franchise starts with an identical{' '}
                    <strong className="text-white">₹100 Crore</strong> budget.
                  </p>
                  <div className="flex justify-between text-[10px] font-game text-[#B8F34A] mt-2 font-bold">
                    <span>PER FRANCHISE: ₹100 CR</span>
                    <span>SERVER LOCKED</span>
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

                {/* Squad Limits */}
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
                            setMinSquad(Math.max(11, minSquad - 1));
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
                          disabled={maxSquad >= DEFAULT_MAX_SQUAD_SIZE}
                          onClick={() => {
                            playSound('button-click');
                            setMaxSquad(
                              Math.min(DEFAULT_MAX_SQUAD_SIZE, maxSquad + 1)
                            );
                          }}
                          className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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

                {/* Bid Increment Rules (Fixed Official Two-Tier Rule) */}
                <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-4 sm:col-span-2">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-[#B8F34A]" />
                      <span>OFFICIAL BID INCREMENT RULES</span>
                    </span>
                    <span className="font-numbers font-black text-xs text-[#B8F34A]">
                      +₹10 L / +₹25 L
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="py-2 px-3 rounded-xl bg-[#0B1E38] border border-[#35C5E8]/30 flex items-center justify-between">
                      <span className="text-white/75 font-game">Below ₹1 Crore</span>
                      <span className="font-numbers font-black text-[#35C5E8]">+₹10 Lakh</span>
                    </div>
                    <div className="py-2 px-3 rounded-xl bg-[#0B1E38] border border-[#B8F34A]/30 flex items-center justify-between">
                      <span className="text-white/75 font-game">₹1 Crore or above</span>
                      <span className="font-numbers font-black text-[#B8F34A]">+₹25 Lakh</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Host Franchise Selection (Optional here, required in Lobby) */}
              <div>
                <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                  <label className="font-game text-xs font-black uppercase text-white/90 tracking-wider">
                    SELECT YOUR FRANCHISE NOW OR IN LOBBY (10 CLUBS)
                  </label>
                  <span className="font-game text-xs font-black text-[#B8F34A]">
                    {selectedFranchise
                      ? `SELECTED: ${selectedFranchise.name} (${selectedFranchise.shortName})`
                      : 'PICK IN LOBBY (UNSELECTED)'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 max-h-52 overflow-y-auto p-1.5 bg-[#071B35]/80 rounded-2xl border border-white/15">
                  {FRANCHISE_CATALOG.map((f) => {
                    const isSelected = f.id === selectedFranchiseId;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          handleSelectFranchise(isSelected ? '' : f.id)
                        }
                        onMouseEnter={handleHover}
                        className={`p-2.5 rounded-xl border-2 transition-all flex flex-col items-center text-center cursor-pointer relative ${
                          isSelected
                            ? 'bg-white/10 shadow-[0_0_15px_rgba(184,243,74,0.25)] scale-[1.02]'
                            : 'border-white/10 hover:border-white/30 bg-[#071B35]'
                        }`}
                        style={
                          isSelected
                            ? { borderColor: f.primaryColor }
                            : undefined
                        }
                      >
                        <FranchiseBadge
                          shortName={f.shortName}
                          primaryColor={f.primaryColor}
                          secondaryColor={f.secondaryColor}
                          textColor={f.textColor}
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

              <button
                type="submit"
                disabled={isSubmitting}
                onMouseEnter={handleHover}
                className="arcade-btn arcade-btn-green w-full py-4 text-base sm:text-lg flex items-center justify-center gap-3 tracking-wider shadow-[0_6px_0_#5E9911,0_15px_30px_rgba(184,243,74,0.4)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 text-[#071B35] animate-spin" />
                    <span>CREATING PRIVATE ROOM...</span>
                  </>
                ) : (
                  <>
                    <PlusCircle className="w-5 h-5 text-[#071B35]" />
                    <span>CREATE TOURNAMENT ROOM & ENTER LOBBY</span>
                    <ArrowRight className="w-5 h-5 text-[#071B35]" />
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {/* TAB 2: JOIN ROOM INTERFACE */}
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
              Enter the private invitation code shared by your room host to join their live waiting lobby.
            </p>

            <form onSubmit={handleJoinSubmit} className="space-y-5">
              <div>
                <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5 tracking-wider">
                  ENTER YOUR USERNAME
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={30}
                  value={joinPlayerName}
                  onChange={(e) => setJoinPlayerName(e.target.value)}
                  placeholder="Enter your display username"
                  className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-4 py-2.5 font-game font-bold text-white text-sm focus:border-[#35C5E8] outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5 tracking-wider">
                  ROOM INVITATION CODE
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={12}
                  value={joinCode}
                  onChange={(e) =>
                    setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  placeholder="e.g. K7M9P2X4"
                  className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-4 py-3 font-numbers font-black text-2xl text-[#FFC94A] tracking-widest uppercase focus:border-[#FFC94A] outline-none transition-colors text-center"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                onMouseEnter={handleHover}
                className="arcade-btn arcade-btn-orange w-full py-4 text-base sm:text-lg flex items-center justify-center gap-3 tracking-wider shadow-[0_6px_0_#A85108,0_15px_30px_rgba(255,129,56,0.4)] cursor-pointer mt-4 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 text-[#071B35] animate-spin" />
                    <span>JOINING TOURNAMENT LOBBY...</span>
                  </>
                ) : (
                  <>
                    <Users className="w-5 h-5 text-[#071B35]" />
                    <span>JOIN TOURNAMENT LOBBY</span>
                    <ArrowRight className="w-5 h-5 text-[#071B35]" />
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {/* ROOM CREATED CONFIRMATION MODAL */}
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
                {createdRoom.name}
              </h3>
              <p className="text-xs text-white/70 max-w-sm mb-5">
                Share this unique room code with your friends so they can join your live auction lobby.
              </p>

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

      <footer className="relative z-20 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-[#050D18]/90 border-t border-white/10 text-center text-[11px] text-white/55 font-game">
        IPL Bid Wars • Private Multiplayer Rooms • ₹100 Cr Virtual Purse
      </footer>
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
