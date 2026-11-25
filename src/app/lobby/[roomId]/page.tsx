'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { INITIAL_FRANCHISES } from '@/lib/mock-data';
import { Franchise, Participant } from '@/lib/types';
import { useAudio } from '@/context/AudioContext';
import {
  getRoom,
  saveRoom,
  prepareAuctionLaunch,
  RoomState,
} from '@/lib/room-store';
import {
  Users,
  Copy,
  Check,
  Play,
  Shield,
  Crown,
  ChevronRight,
  ArrowLeft,
  Info,
  Clock,
  Coins,
  TrendingUp,
  Lock,
  Plus,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';

export default function WaitingLobbyPage() {
  const params = useParams();
  const router = useRouter();
  const roomId = ((params?.roomId as string) || 'BID2026').toUpperCase();

  const { playSound, unlockAudio } = useAudio();

  // Room state loaded from store
  const [room, setRoom] = useState<RoomState | null>(null);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'lobby' | 'franchises'>('lobby');

  // Load and subscribe to room data
  useEffect(() => {
    const loadedRoom = getRoom(roomId);
    setRoom(loadedRoom);
    playSound('room-joined');
  }, [roomId, playSound]);

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#101C32] text-white select-none">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 text-[#B8F34A] animate-spin" />
          <span className="font-game text-sm uppercase tracking-wider text-white/80">
            CONNECTING TO LOBBY #{roomId}...
          </span>
        </div>
      </div>
    );
  }

  const { settings, participants, currentUserPlayerName, currentUserFranchiseId, isHost } = room;

  // Find user participant record
  const currentParticipant =
    participants.find(
      (p) =>
        p.username.toLowerCase() === currentUserPlayerName.toLowerCase() ||
        (isHost && p.isHost)
    ) || participants[0];

  const isUserReady = currentParticipant?.isReady ?? false;

  // Find user's selected franchise
  const userFranchise =
    INITIAL_FRANCHISES.find((f) => f.id === currentUserFranchiseId) || INITIAL_FRANCHISES[0];

  // Count ready participants
  const readyParticipants = participants.filter((p) => p.isReady);
  const readyCount = readyParticipants.length;
  const totalCount = participants.length;
  const canStartAuction = readyCount >= 2;

  // Map of claimed franchise IDs to participant who claimed them
  const claimedFranchiseMap = new Map<string, Participant>();
  participants.forEach((p) => {
    if (p.franchiseId) {
      claimedFranchiseMap.set(p.franchiseId, p);
    }
  });

  // Sound handler
  const handleHover = () => {
    playSound('button-hover');
  };

  // Copy Room Code
  const handleCopyCode = () => {
    playSound('button-click');
    if (typeof window !== 'undefined' && navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(room.code).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    } else {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Toggle User Ready Status
  const handleToggleReady = () => {
    unlockAudio();
    playSound('button-click');

    const nextReady = !isUserReady;
    const updatedParticipants = participants.map((p) => {
      if (p.id === currentParticipant.id || (isHost && p.isHost)) {
        return { ...p, isReady: nextReady };
      }
      return p;
    });

    const updatedRoom: RoomState = {
      ...room,
      participants: updatedParticipants,
    };

    setRoom(updatedRoom);
    saveRoom(updatedRoom);
  };

  // Select Franchise
  const handleSelectFranchise = (franchise: Franchise) => {
    const existingClaim = claimedFranchiseMap.get(franchise.id);
    if (existingClaim && existingClaim.id !== currentParticipant.id) {
      playSound('error');
      return;
    }

    playSound('selection');

    // If changing franchise, user is automatically unreadied to review
    const updatedParticipants = participants.map((p) => {
      if (p.id === currentParticipant.id || (isHost && p.isHost)) {
        return { ...p, franchiseId: franchise.id, isReady: false };
      }
      return p;
    });

    const updatedRoom: RoomState = {
      ...room,
      currentUserFranchiseId: franchise.id,
      participants: updatedParticipants,
    };

    setRoom(updatedRoom);
    saveRoom(updatedRoom);
    setActiveTab('lobby');
  };

  // Simulation Helper: Toggle simulated participant's ready status
  const handleToggleSimParticipantReady = (participantId: string) => {
    playSound('button-click');
    const updated = participants.map((p) => {
      if (p.id === participantId) {
        return { ...p, isReady: !p.isReady };
      }
      return p;
    });

    const updatedRoom: RoomState = {
      ...room,
      participants: updated,
    };
    setRoom(updatedRoom);
    saveRoom(updatedRoom);
  };

  // Simulation Helper: Add simulated participant
  const handleAddMockParticipant = () => {
    if (participants.length >= settings.maxParticipants) {
      playSound('error');
      return;
    }

    playSound('button-click');

    // Find an unassigned franchise
    const unclaimed = INITIAL_FRANCHISES.filter((f) => !claimedFranchiseMap.has(f.id));
    const randomFranchise = unclaimed.length > 0 ? unclaimed[0] : INITIAL_FRANCHISES[2];

    const mockNames = ['ViratKing', 'DhoniMaster', 'KlStar', 'BumrahToeCrusher', 'ShubmanAce', 'GillPower'];
    const chosenName = mockNames[participants.length % mockNames.length];

    const newParticipant: Participant = {
      id: `sim-${Date.now()}`,
      username: `${chosenName}${Math.floor(Math.random() * 90 + 10)}`,
      isHost: false,
      franchiseId: randomFranchise.id,
      isReady: true,
      isOnline: true,
      pingMs: Math.floor(25 + Math.random() * 30),
      avatarSeed: randomFranchise.shortName.toLowerCase(),
    };

    const updatedRoom: RoomState = {
      ...room,
      participants: [...participants, newParticipant],
    };

    setRoom(updatedRoom);
    saveRoom(updatedRoom);
  };

  // Start Auction
  const handleStartAuction = () => {
    if (!canStartAuction) {
      playSound('error');
      return;
    }

    unlockAudio();
    playSound('auction-start');
    prepareAuctionLaunch(room);
    router.push('/auction/demo');
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white select-none">
      {/* Stadium Environment Background */}
      <StadiumIllustration showCrowd={true} showPitch={true} />

      <TopNavigation />

      <main className="relative z-10 flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 w-full">
        {/* Navigation & Prototype Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <Link
            href="/rooms"
            onClick={() => playSound('button-click')}
            onMouseEnter={handleHover}
            className="inline-flex items-center gap-1.5 text-xs font-game font-bold text-white/70 hover:text-[#B8F34A] transition-colors py-1.5 px-3 rounded-xl bg-[#071B35]/80 border border-white/15 w-fit"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>LEAVE LOBBY</span>
          </Link>

          {/* Prototype Notice */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFC94A]/10 border border-[#FFC94A]/30 text-[11px] font-game text-[#FFC94A]">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>LOCAL PROTOTYPE: Room is running in local browser demo mode. Multiplayer is simulated.</span>
          </div>
        </div>

        {/* ======================================================== */}
        {/* LOBBY HERO BANNER (Room Code, Host, Countdown Ready)       */}
        {/* ======================================================== */}
        <div className="game-card-elevated p-6 sm:p-8 border-2 border-[#B8F34A]/40 shadow-[0_20px_70px_rgba(0,0,0,0.85)] mb-6 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            {/* Left: Tournament & Host info */}
            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-game font-bold bg-[#B8F34A]/20 text-[#B8F34A] border border-[#B8F34A]/40 animate-pulse flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#B8F34A]" />
                  <span>MULTIPLAYER LOBBY OPEN</span>
                </span>
                <span className="text-xs font-game text-[#35C5E8]">
                  • {readyCount}/{totalCount} MANAGERS READY
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl text-white uppercase tracking-wide leading-tight">
                {settings.name}
              </h1>

              <div className="flex items-center gap-3 mt-2 text-xs font-game text-white/70 flex-wrap">
                <span className="flex items-center gap-1 bg-[#071B35] px-2.5 py-1 rounded-lg border border-white/10">
                  <Crown className="w-3.5 h-3.5 text-[#FFC94A]" />
                  <span>HOST: <strong className="text-white">{settings.hostName}</strong></span>
                </span>
                <span>•</span>
                <span>Cap: {totalCount}/{settings.maxParticipants} Slots</span>
              </div>
            </div>

            {/* Right: Copyable Room Code Card & Start Auction CTA */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {/* Room Code Box */}
              <div className="bg-[#071B35] border-2 border-white/20 rounded-2xl p-3 flex items-center justify-between sm:justify-start gap-3">
                <div className="text-left">
                  <span className="text-[10px] font-game text-white/50 uppercase block leading-none">
                    ROOM CODE
                  </span>
                  <span className="font-numbers font-black text-xl sm:text-2xl text-[#FFC94A] tracking-wider">
                    #{room.code}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  onMouseEnter={handleHover}
                  className={`arcade-btn px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer ${
                    copied ? 'arcade-btn-green' : 'arcade-btn-dark border-white/25'
                  }`}
                  title="Copy room code"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'COPIED' : 'COPY'}</span>
                </button>
              </div>

              {/* Host Start Auction Button */}
              {isHost && (
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    disabled={!canStartAuction}
                    onClick={handleStartAuction}
                    onMouseEnter={handleHover}
                    className={`arcade-btn py-3.5 px-6 text-sm sm:text-base flex items-center justify-center gap-2.5 tracking-wider shadow-lg ${
                      canStartAuction
                        ? 'arcade-btn-green cursor-pointer shadow-[0_6px_0_#5E9911,0_12px_25px_rgba(184,243,74,0.4)]'
                        : 'bg-white/10 text-white/40 border-white/10 cursor-not-allowed shadow-none'
                    }`}
                  >
                    <Play className="w-5 h-5 text-[#071B35]" />
                    <span>START LIVE AUCTION</span>
                  </button>
                  {!canStartAuction && (
                    <span className="text-[10px] font-game text-[#FF5D68] mt-1.5 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Requires at least 2 ready managers
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Room Settings Pill Strip */}
          <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center gap-3 text-xs font-game">
            <span className="px-3 py-1 rounded-xl bg-[#071B35] border border-white/10 text-[#B8F34A] flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-[#FFC94A]" />
              <span>Purse: ₹{settings.purse} Cr</span>
            </span>
            <span className="px-3 py-1 rounded-xl bg-[#071B35] border border-white/10 text-[#35C5E8] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Clock: {settings.timerSeconds}s</span>
            </span>
            <span className="px-3 py-1 rounded-xl bg-[#071B35] border border-white/10 text-[#FFC94A] flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              <span>Squad: {settings.minSquad}–{settings.maxSquad} Players</span>
            </span>
            <span className="px-3 py-1 rounded-xl bg-[#071B35] border border-white/10 text-white/80 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#B8F34A]" />
              <span>Increment: +₹{settings.bidIncrement >= 1 ? `${settings.bidIncrement} Cr` : `${settings.bidIncrement * 100} L`}</span>
            </span>
          </div>
        </div>

        {/* Mode Navigation Tabs */}
        <div className="flex items-center gap-2 mb-6 border-b border-white/10 pb-3">
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              setActiveTab('lobby');
            }}
            onMouseEnter={handleHover}
            className={`py-2 px-4 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'lobby'
                ? 'bg-[#B8F34A] text-[#071B35] shadow-md'
                : 'text-white/60 hover:text-white bg-[#071B35]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>MANAGERS LOBBY ({totalCount}/{settings.maxParticipants})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              setActiveTab('franchises');
            }}
            onMouseEnter={handleHover}
            className={`py-2 px-4 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'franchises'
                ? 'bg-[#35C5E8] text-[#071B35] shadow-md'
                : 'text-white/60 hover:text-white bg-[#071B35]'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>FRANCHISE SELECTION ({INITIAL_FRANCHISES.length - claimedFranchiseMap.size} AVAILABLE)</span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* VIEW 1: LOBBY & PARTICIPANTS OVERVIEW                     */}
        {/* ======================================================== */}
        {activeTab === 'lobby' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 8 Cols: Participants Roster Grid */}
            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B8F34A] animate-pulse" />
                  <h2 className="font-game font-black text-xs sm:text-sm text-white uppercase tracking-wider">
                    CONNECTED MANAGERS ({totalCount}/{settings.maxParticipants})
                  </h2>
                </div>
                {/* Simulation helper button to add manager */}
                {participants.length < settings.maxParticipants && (
                  <button
                    type="button"
                    onClick={handleAddMockParticipant}
                    onMouseEnter={handleHover}
                    className="arcade-btn arcade-btn-dark px-3 py-1 text-[11px] flex items-center gap-1.5 cursor-pointer text-[#35C5E8] border-[#35C5E8]/30 hover:border-[#35C5E8]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>ADD MOCK MANAGER</span>
                  </button>
                )}
              </div>

              {/* Participant Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {participants.map((p) => {
                  const pFranchise = INITIAL_FRANCHISES.find((f) => f.id === p.franchiseId);
                  const isCurrent =
                    p.username.toLowerCase() === currentUserPlayerName.toLowerCase() ||
                    (isHost && p.isHost && p.id === 'user-host');

                  return (
                    <div
                      key={p.id}
                      className={`game-card p-4 flex flex-col justify-between border-2 transition-all relative ${
                        isCurrent
                          ? 'border-[#B8F34A] bg-[#071B35]/95 shadow-[0_0_20px_rgba(184,243,74,0.25)]'
                          : 'border-white/15 bg-[#071B35]/80'
                      }`}
                    >
                      {/* Top Row: Avatar + Name + Host Crown */}
                      <div className="flex items-start justify-between gap-2.5 mb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Avatar Circle */}
                          <div
                            className="w-11 h-11 rounded-2xl flex items-center justify-center font-display text-xl text-white font-black shadow-md shrink-0 border-2"
                            style={{
                              backgroundColor: pFranchise?.primaryColor || '#2563EB',
                              borderColor: pFranchise?.accentColor || '#35C5E8',
                            }}
                          >
                            {p.username.charAt(0).toUpperCase()}
                          </div>

                          <div className="truncate">
                            <div className="flex items-center gap-1.5">
                              <span className="font-game font-black text-sm text-white truncate">
                                {p.username}
                              </span>
                              {p.isHost && (
                                <span
                                  title="Room Host"
                                  className="px-1.5 py-0.2 rounded bg-[#FFC94A] text-[#071B35] text-[9px] font-game font-bold flex items-center gap-0.5"
                                >
                                  <Crown className="w-2.5 h-2.5" />
                                  <span>HOST</span>
                                </span>
                              )}
                              {isCurrent && (
                                <span className="px-1.5 py-0.2 rounded bg-[#B8F34A] text-[#071B35] text-[9px] font-game font-bold">
                                  YOU
                                </span>
                              )}
                            </div>

                            {/* Assigned Franchise */}
                            {pFranchise ? (
                              <div className="flex items-center gap-1.5 mt-0.5 text-xs text-white/70 truncate">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: pFranchise.primaryColor }}
                                />
                                <span className="font-game font-bold truncate">
                                  {pFranchise.name} ({pFranchise.shortName})
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-white/40 italic">
                                Picking franchise...
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Ready Status Badge */}
                        <div className="text-right shrink-0">
                          {p.isReady ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-game font-black bg-[#B8F34A]/20 text-[#B8F34A] border border-[#B8F34A]/50 animate-pulse">
                              <Check className="w-3 h-3 stroke-[3]" />
                              <span>READY</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-game font-black bg-[#FF8138]/20 text-[#FF8138] border border-[#FF8138]/50">
                              <span>CHOOSING</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Card Footer: Ping latency & Simulation control */}
                      <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-[10px] font-game text-white/50">
                        <span className="font-mono">Ping: {p.pingMs}ms</span>

                        {/* If simulated participant, allow toggling ready status */}
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleToggleSimParticipantReady(p.id)}
                            onMouseEnter={handleHover}
                            className="text-[#35C5E8] hover:underline cursor-pointer"
                          >
                            {p.isReady ? 'Set Not Ready' : 'Set Ready'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Open Slots Indicator */}
                {Array.from({ length: Math.max(0, settings.maxParticipants - participants.length) }).map(
                  (_, i) => (
                    <div
                      key={`empty-${i}`}
                      className="game-card p-4 border-2 border-dashed border-white/15 bg-[#071B35]/40 flex flex-col items-center justify-center text-center py-6"
                    >
                      <Users className="w-6 h-6 text-white/20 mb-1" />
                      <span className="font-game font-black text-xs text-white/40 uppercase">
                        SLOT #{participants.length + i + 1} OPEN
                      </span>
                      <span className="text-[10px] font-mono text-white/30 mt-0.5">
                        Share Code: #{room.code}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Right 4 Cols: Current User Manager Console & Status */}
            <div className="lg:col-span-4 space-y-5">
              {/* Manager Status Card */}
              <div className="game-card-elevated p-5 border-2 border-[#B8F34A] shadow-[0_10px_40px_rgba(184,243,74,0.2)]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-game font-black uppercase text-[#B8F34A] tracking-wider">
                    YOUR MANAGER CONTROL
                  </span>
                  {!isUserReady && (
                    <button
                      type="button"
                      onClick={() => {
                        playSound('button-click');
                        setActiveTab('franchises');
                      }}
                      onMouseEnter={handleHover}
                      className="text-xs font-game font-bold text-[#35C5E8] hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>Change Club</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Franchise presentation */}
                <div className="flex items-center gap-3.5 mb-4 bg-[#071B35] p-3 rounded-2xl border border-white/15">
                  <FranchiseBadge
                    shortName={userFranchise.shortName}
                    primaryColor={userFranchise.primaryColor}
                    secondaryColor={userFranchise.secondaryColor}
                    size="md"
                    isActive={true}
                  />
                  <div>
                    <h3 className="font-game font-black text-sm text-white uppercase">
                      {userFranchise.name}
                    </h3>
                    <p className="text-[11px] text-white/60">
                      Purse: <strong className="text-[#B8F34A] font-numbers font-bold">₹{settings.purse} Cr</strong>
                    </p>
                  </div>
                </div>

                {/* Ready Toggle Action Button */}
                <button
                  type="button"
                  onClick={handleToggleReady}
                  onMouseEnter={handleHover}
                  className={`arcade-btn w-full py-3.5 text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-md ${
                    isUserReady
                      ? 'arcade-btn-dark border-[#FF8138]/50 text-[#FF8138] hover:border-[#FF8138]'
                      : 'arcade-btn-green'
                  }`}
                >
                  {isUserReady ? (
                    <>
                      <span>NOT READY (EDIT SQUAD)</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>I AM READY TO BID!</span>
                    </>
                  )}
                </button>

                {isUserReady && (
                  <p className="text-[10px] text-center font-game text-[#B8F34A] mt-2">
                    ✓ You are locked in and ready for the hammer!
                  </p>
                )}
              </div>

              {/* Tournament Guidelines Summary */}
              <div className="game-card p-5 border border-white/15">
                <h3 className="font-game font-black text-xs text-white uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#FFC94A]" />
                  <span>TOURNAMENT REGULATIONS</span>
                </h3>

                <div className="space-y-2 text-xs font-game text-white/70 divide-y divide-white/10">
                  <div className="pt-2 flex justify-between">
                    <span className="text-white/50">Virtual Purse:</span>
                    <span className="font-numbers font-black text-[#B8F34A]">₹{settings.purse} Cr</span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-white/50">Gavel Countdown:</span>
                    <span className="font-numbers font-black text-[#35C5E8]">{settings.timerSeconds}s</span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-white/50">Squad Capacity:</span>
                    <span className="font-numbers font-black text-[#FFC94A]">
                      {settings.minSquad} – {settings.maxSquad} Players
                    </span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-white/50">Bid Stepping:</span>
                    <span className="font-numbers font-black text-white">
                      +₹{settings.bidIncrement >= 1 ? `${settings.bidIncrement} Cr` : `${settings.bidIncrement * 100} L`}
                    </span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-white/50">Player Pool:</span>
                    <span className="font-numbers font-black text-[#B8F34A]">24 Marquee Stars</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW 2: FRANCHISE SELECTION ARENA                         */}
        {/* ======================================================== */}
        {activeTab === 'franchises' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide">
                  CLAIM YOUR FRANCHISE IDENTITY
                </h2>
                <p className="text-xs sm:text-sm text-white/70 font-medium mt-1">
                  Pick an available franchise for room <strong className="text-[#FFC94A]">#{room.code}</strong>. Two participants cannot claim the same club.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  playSound('button-click');
                  setActiveTab('lobby');
                }}
                onMouseEnter={handleHover}
                className="arcade-btn arcade-btn-dark px-4 py-2 text-xs uppercase"
              >
                Back to Lobby Roster
              </button>
            </div>

            {/* Franchises Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {INITIAL_FRANCHISES.map((f) => {
                const claimedParticipant = claimedFranchiseMap.get(f.id);
                const isClaimedByMe =
                  claimedParticipant?.username.toLowerCase() ===
                  currentUserPlayerName.toLowerCase();
                const isClaimedByOther = !!claimedParticipant && !isClaimedByMe;
                const isSelected = f.id === currentUserFranchiseId;

                return (
                  <div
                    key={f.id}
                    className={`game-card p-5 border-2 transition-all flex flex-col justify-between relative overflow-hidden ${
                      isSelected
                        ? 'border-[#B8F34A] bg-[#071B35] shadow-[0_0_25px_rgba(184,243,74,0.3)]'
                        : isClaimedByOther
                        ? 'border-white/10 opacity-50 bg-[#071B35]/50'
                        : 'border-white/15 hover:border-white/35 bg-[#071B35]'
                    }`}
                  >
                    {/* Color Accent Bar */}
                    <div
                      className="absolute top-0 left-0 right-0 h-1.5"
                      style={{
                        background: `linear-gradient(90deg, ${f.primaryColor}, ${f.secondaryColor})`,
                      }}
                    />

                    <div>
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-3 mb-3 mt-1">
                        <div className="flex items-center gap-3">
                          <FranchiseBadge
                            shortName={f.shortName}
                            primaryColor={f.primaryColor}
                            secondaryColor={f.secondaryColor}
                            size="md"
                            isActive={isSelected}
                          />
                          <div>
                            <h3 className="font-game font-black text-sm sm:text-base text-white uppercase">
                              {f.name}
                            </h3>
                            <span className="text-[10px] font-game text-white/50 block">
                              {f.city} • {f.homeGround}
                            </span>
                          </div>
                        </div>

                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full bg-[#B8F34A] text-[#071B35] text-[10px] font-game font-black">
                            YOUR CLUB
                          </span>
                        )}
                        {isClaimedByOther && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FF5D68]/20 border border-[#FF5D68]/40 text-[#FF5D68] text-[9px] font-game font-bold flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>TAKEN</span>
                          </span>
                        )}
                      </div>

                      {/* Motto */}
                      <p className="text-xs text-white/60 italic mb-4 font-medium">
                        &quot;{f.motto}&quot;
                      </p>

                      {/* Stats Grid */}
                      <div className="bg-[#101C32] p-2.5 rounded-xl border border-white/10 text-xs font-game space-y-1 mb-4">
                        <div className="flex justify-between">
                          <span className="text-white/50">Allocated Purse:</span>
                          <span className="font-numbers font-black text-[#B8F34A]">
                            ₹{settings.purse} Cr
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-white/50">Squad Slots:</span>
                          <span className="font-numbers text-white">
                            {settings.minSquad}–{settings.maxSquad} Players
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Button */}
                    <button
                      type="button"
                      disabled={isClaimedByOther}
                      onClick={() => handleSelectFranchise(f)}
                      onMouseEnter={handleHover}
                      className={`arcade-btn w-full py-2.5 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? 'arcade-btn-green'
                          : isClaimedByOther
                          ? 'bg-white/5 text-white/30 border-white/10 cursor-not-allowed shadow-none'
                          : 'arcade-btn-dark border-white/25 hover:border-[#35C5E8]'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>CURRENTLY SELECTED</span>
                        </>
                      ) : isClaimedByOther ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>CLAIMED BY {claimedParticipant?.username}</span>
                        </>
                      ) : (
                        <>
                          <span>CLAIM THIS FRANCHISE</span>
                        </>
                      )}
                    </button>
                  </div>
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
