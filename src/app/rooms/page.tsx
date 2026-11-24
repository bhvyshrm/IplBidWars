'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { FranchiseCard } from '@/components/franchise/FranchiseCard';
import {
  INITIAL_FRANCHISES,
  MOCK_PARTICIPANTS,
} from '@/lib/mock-data';
import { Franchise } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';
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
  KeyRound,
  AlertCircle,
  Coins,
  Settings2,
  Clock,
  UserCheck,
} from 'lucide-react';

export default function RoomsPage() {
  const router = useRouter();
  const { playSound, unlockAudio } = useAudio();

  // Active Tab: 'create' | 'join'
  const [activeTab, setActiveTab] = useState<'create' | 'join'>('create');

  // Franchise Selection State
  const [franchises, setFranchises] = useState<Franchise[]>(INITIAL_FRANCHISES);
  const [selectedFranchiseId, setSelectedFranchiseId] = useState<string>('blr-titans');

  // Option A — Create Room Form State
  const [roomName, setRoomName] = useState('Premier Clash 2026');
  const [hostName, setHostName] = useState('AuctioneerPro');
  const [maxPlayers, setMaxPlayers] = useState<number>(10);
  const [virtualPurse, setVirtualPurse] = useState<number>(120); // Default ₹120 Cr
  const [minSquad, setMinSquad] = useState<number>(18);
  const [maxSquad, setMaxSquad] = useState<number>(25); // Default 25 players
  const [auctionTimer, setAuctionTimer] = useState<number>(15); // Default 15 seconds

  // Option B — Join Room Form State
  const [joinRoomCode, setJoinRoomCode] = useState('');
  const [joinPlayerName, setJoinPlayerName] = useState('CricketStrategist');

  // Status & Validation
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Active Room State (Pre-populated with active demo room so users can immediately test)
  const [activeRoomState, setActiveRoomState] = useState<{
    code: string;
    roomName: string;
    hostName: string;
    maxPlayers: number;
    purse: number;
    maxSquad: number;
    timer: number;
    isJoined: boolean;
  }>({
    code: 'BID2026',
    roomName: 'Grand Auction League 2026',
    hostName: 'AuctioneerPro',
    maxPlayers: 10,
    purse: 120,
    maxSquad: 25,
    timer: 15,
    isJoined: true,
  });

  // Restore room state if available in sessionStorage on initial mount
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('ipl_bidwars_room');
      if (saved) {
        const parsed = JSON.parse(saved);
        setActiveRoomState(parsed);
        if (parsed.selectedFranchiseId) {
          setSelectedFranchiseId(parsed.selectedFranchiseId);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const handleSelectFranchise = (franchise: Franchise) => {
    if (franchise.claimedBy && franchise.claimedBy !== 'AuctioneerPro (You)' && franchise.claimedBy !== joinPlayerName) {
      playSound('error');
      return;
    }

    playSound('selection');
    setSelectedFranchiseId(franchise.id);
    setFranchises((prev) =>
      prev.map((f) => {
        if (f.id === franchise.id) {
          return { ...f, claimedBy: 'You (Selected)' };
        }
        if (f.claimedBy === 'You (Selected)') {
          return { ...f, claimedBy: undefined };
        }
        return f;
      })
    );

    // Persist user selection
    try {
      const current = sessionStorage.getItem('ipl_bidwars_room');
      const parsed = current ? JSON.parse(current) : activeRoomState;
      sessionStorage.setItem('ipl_bidwars_room', JSON.stringify({ ...parsed, selectedFranchiseId: franchise.id }));
    } catch {
      // ignore
    }
  };

  const selectedFranchise = franchises.find((f) => f.id === selectedFranchiseId) || franchises[0];

  // Handle Option A: Create Room
  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setErrorMessage(null);

    if (!roomName.trim()) {
      playSound('error');
      setErrorMessage('Please enter a room name.');
      return;
    }
    if (!hostName.trim()) {
      playSound('error');
      setErrorMessage('Please enter a host manager name.');
      return;
    }
    if (minSquad >= maxSquad) {
      playSound('error');
      setErrorMessage('Maximum squad size must be greater than minimum squad size.');
      return;
    }

    // Generate simulated room code
    const generatedCode = 'BID' + Math.floor(1000 + Math.random() * 9000);
    const newRoom = {
      code: generatedCode,
      roomName: roomName.trim(),
      hostName: hostName.trim(),
      maxPlayers,
      purse: virtualPurse,
      maxSquad,
      timer: auctionTimer,
      isJoined: false,
    };

    playSound('room-created');
    setActiveRoomState(newRoom);
    setSuccessMessage(`Room "${roomName}" created successfully! Code: ${generatedCode}`);
    try {
      sessionStorage.setItem('ipl_bidwars_room', JSON.stringify({ ...newRoom, selectedFranchiseId }));
    } catch {
      // ignore
    }
  };

  // Handle Option B: Join Room
  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setErrorMessage(null);

    const cleanCode = joinRoomCode.trim().toUpperCase();
    if (!cleanCode) {
      playSound('error');
      setErrorMessage('Please enter a room code.');
      return;
    }
    if (!joinPlayerName.trim()) {
      playSound('error');
      setErrorMessage('Please enter your player manager name.');
      return;
    }

    // Demo code validation: accept BID2026, WARS26, or any 6-7 char code
    const validCodes = ['BID2026', 'WARS26', 'IPL2026', 'DEMO10'];
    const isValid = validCodes.includes(cleanCode) || cleanCode.startsWith('BID');

    if (!isValid) {
      playSound('error');
      setErrorMessage(`Room "${cleanCode}" not found. Try active demo code: BID2026 or WARS26.`);
      return;
    }

    const joinedRoom = {
      code: cleanCode,
      roomName: cleanCode === 'BID2026' ? 'Grand Auction League 2026' : 'Premier Clash 2026',
      hostName: 'AuctioneerPro',
      maxPlayers: 10,
      purse: 120,
      maxSquad: 25,
      timer: 15,
      isJoined: true,
    };

    playSound('room-joined');
    setActiveRoomState(joinedRoom);
    setSuccessMessage(`Successfully joined room ${cleanCode}!`);
    try {
      sessionStorage.setItem('ipl_bidwars_room', JSON.stringify({ ...joinedRoom, selectedFranchiseId }));
    } catch {
      // ignore
    }
  };

  const copyRoomCode = (code: string) => {
    playSound('button-click');
    if (typeof window !== 'undefined' && navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(() => {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      }).catch(() => {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      });
    } else {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleStartAuction = () => {
    unlockAudio();
    playSound('button-click');
    router.push('/auction/demo');
  };

  return (
    <div className="min-h-screen flex flex-col stadium-bg text-[#F8FAFC]">
      <TopNavigation />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 pb-6 border-b border-[#242D3D]">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#929BAA] hover:text-[#C7F36B] transition-colors py-1 px-2.5 rounded-lg bg-[#141821] border border-[#242D3D]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>BACK TO HOME</span>
              </Link>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30 uppercase">
                ⚡ DEMO LOBBY • MOCK STATE
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#F8FAFC] uppercase tracking-tight">
              LET&apos;S GET YOUR AUCTION STARTED.
            </h1>
            <p className="text-xs sm:text-sm text-[#929BAA] mt-1">
              Gather your squad. Set the rules. Get ready to bid.
            </p>
          </div>

          {/* Quick Direct Link to Live Auction Demo */}
          <div className="shrink-0">
            <Link href="/auction/demo">
              <Button
                variant="outline"
                size="sm"
                rightIcon={<ArrowRight className="w-4 h-4 text-[#C7F36B]" />}
                className="text-xs font-bold uppercase tracking-wider"
              >
                Jump Straight to Demo Auction
              </Button>
            </Link>
          </div>
        </div>

        {/* Global Notifications */}
        {errorMessage && (
          <div className="mb-6 p-4 rounded-2xl bg-[#FF5D68]/15 border border-[#FF5D68]/40 text-[#FF5D68] text-xs flex items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-xs font-mono underline hover:text-[#F8FAFC] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {successMessage && (
          <div className="mb-6 p-4 rounded-2xl bg-[#C7F36B]/15 border border-[#C7F36B]/40 text-[#C7F36B] text-xs flex items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span className="font-bold">{successMessage}</span>
            </div>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-xs font-mono underline hover:text-[#F8FAFC] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ROOM PREVIEW BANNER */}
        {activeRoomState && (
          <div className="mb-8 rounded-3xl bg-[#141821] border border-[#C7F36B] p-6 sm:p-8 shadow-[0_0_40px_rgba(199,243,107,0.18)] relative overflow-hidden">
            <div className="absolute top-0 right-0 w-80 h-80 bg-[#C7F36B]/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#C7F36B]/20 text-[#C7F36B] border border-[#C7F36B]/40 animate-pulse flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#C7F36B]" />
                    LOBBY READY
                  </span>
                  <span className="text-xs font-mono text-[#929BAA]">
                    Host: <strong className="text-[#F8FAFC]">{activeRoomState.hostName}</strong>
                  </span>
                  <span className="text-xs font-mono text-[#929BAA]">
                    • {MOCK_PARTICIPANTS.length}/{activeRoomState.maxPlayers} Participants Connected
                  </span>
                </div>

                <h2 className="text-2xl sm:text-3xl font-black text-[#F8FAFC] uppercase tracking-tight">
                  {activeRoomState.roomName}
                </h2>

                {/* Settings summary badges */}
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-mono text-[#929BAA]">
                  <span className="px-2.5 py-1 rounded-xl bg-[#090B10] border border-[#242D3D] text-[#C7F36B] font-bold">
                    Purse: {formatCrores(activeRoomState.purse)}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-[#090B10] border border-[#242D3D] text-[#F8FAFC]">
                    Squad: Max {activeRoomState.maxSquad} Players
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-[#090B10] border border-[#242D3D] text-[#FF9F43]">
                    Timer: {activeRoomState.timer}s per bid
                  </span>
                  {selectedFranchise && (
                    <span className="px-2.5 py-1 rounded-xl bg-[#090B10] border border-[#242D3D] text-[#F8FAFC] flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: selectedFranchise.primaryColor }}
                      />
                      <span>Your Franchise: <strong className="text-[#C7F36B]">{selectedFranchise.name}</strong></span>
                    </span>
                  )}
                </div>
              </div>

              {/* Room Code & Start Auction Button */}
              <div className="flex flex-wrap items-center gap-4">
                <div className="bg-[#090B10] border border-[#242D3D] rounded-2xl px-4 py-2.5 flex items-center gap-3">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#929BAA] block">Room Code</span>
                    <span className="font-mono font-black text-xl text-[#C7F36B] tracking-wider">
                      {activeRoomState.code}
                    </span>
                  </div>
                  <button
                    onClick={() => copyRoomCode(activeRoomState.code)}
                    className="p-2.5 rounded-xl bg-[#1C2330] border border-[#242D3D] hover:border-[#C7F36B] text-[#929BAA] hover:text-[#F8FAFC] transition-all cursor-pointer"
                    title="Copy Room Code"
                  >
                    {copiedCode ? <Check className="w-4 h-4 text-[#C7F36B]" /> : <Copy className="w-4 h-4 text-[#929BAA]" />}
                  </button>
                </div>

                <Button
                  size="lg"
                  variant="primary"
                  onClick={handleStartAuction}
                  leftIcon={<Play className="w-5 h-5 text-[#090B10]" />}
                  className="uppercase tracking-wider font-black shadow-xl px-7"
                >
                  START AUCTION
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* MOCK PARTICIPANT LOBBY GRID */}
        {activeRoomState && (
          <section className="mb-10 rounded-3xl bg-[#141821] border border-[#242D3D] p-6 sm:p-8 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-6 border-b border-[#242D3D]">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1C2330] border border-[#C7F36B]/30 text-[10px] font-mono font-bold text-[#C7F36B] uppercase mb-1">
                  <Users className="w-3 h-3" />
                  <span>MOCK PARTICIPANT LOBBY • {MOCK_PARTICIPANTS.length}/{activeRoomState.maxPlayers} MANAGERS CONNECTED</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-[#F8FAFC] uppercase tracking-tight">
                  Lobby Participants
                </h3>
                <p className="text-xs text-[#929BAA] mt-0.5">
                  Simulated managers connected to your room awaiting auction start.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C7F36B] animate-pulse" />
                <span className="text-xs font-mono font-bold text-[#C7F36B]">LOBBY READY</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 mb-6">
              {MOCK_PARTICIPANTS.map((participant) => {
                const participantFranchise = franchises.find((f) => f.id === participant.franchiseId);
                const isCurrentUser = participant.id === 'user-host' || participant.username === hostName || participant.username === joinPlayerName;

                return (
                  <div
                    key={participant.id}
                    className={`p-3.5 rounded-2xl border transition-all ${
                      isCurrentUser
                        ? 'bg-[#1C2330] border-[#C7F36B]/60 shadow-[0_0_15px_rgba(199,243,107,0.15)] ring-1 ring-[#C7F36B]/40'
                        : 'bg-[#090B10] border-[#242D3D]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center font-black text-[10px] text-white"
                          style={{ backgroundColor: participantFranchise?.primaryColor || '#C7F36B' }}
                        >
                          {participantFranchise?.shortName || 'BID'}
                        </div>
                        <div className="truncate">
                          <span className="text-xs font-bold text-[#F8FAFC] block truncate">
                            {isCurrentUser ? `${participant.username} (You)` : participant.username}
                          </span>
                          <span className="text-[10px] font-mono text-[#929BAA] block">
                            {participant.isHost ? 'Host Manager' : 'Player'}
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[#929BAA]">
                        {participant.pingMs}ms
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#242D3D] text-[11px]">
                      <span className="text-[#929BAA] truncate max-w-[120px]">
                        {participantFranchise?.name || 'Unassigned'}
                      </span>
                      {participant.isReady ? (
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-[10px] text-[#C7F36B]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B]" />
                          READY
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-[10px] text-[#FF9F43]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FF9F43]" />
                          CHOOSING
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Open Slots */}
              {Array.from({ length: Math.max(0, activeRoomState.maxPlayers - MOCK_PARTICIPANTS.length) }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className="p-3.5 rounded-2xl border border-dashed border-[#242D3D] bg-[#090B10]/40 flex flex-col items-center justify-center text-center py-5"
                >
                  <Users className="w-5 h-5 text-[#929BAA]/40 mb-1" />
                  <span className="text-xs font-mono font-bold text-[#929BAA]/60 uppercase">
                    Slot #{MOCK_PARTICIPANTS.length + i + 1} Open
                  </span>
                  <span className="text-[10px] text-[#929BAA]/40 mt-0.5">
                    Share code: {activeRoomState.code}
                  </span>
                </div>
              ))}
            </div>

            {/* Launch Banner inside lobby */}
            <div className="pt-4 border-t border-[#242D3D] flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#C7F36B]/15 border border-[#C7F36B]/30 flex items-center justify-center text-[#C7F36B]">
                  <Play className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-[#F8FAFC] uppercase">
                    All set to begin the bidding war?
                  </h4>
                  <p className="text-xs text-[#929BAA]">
                    Click Start Auction to enter the live demo auction arena as {selectedFranchise?.name || 'your franchise'}.
                  </p>
                </div>
              </div>

              <Button
                size="lg"
                variant="primary"
                onClick={handleStartAuction}
                leftIcon={<Play className="w-5 h-5 text-[#090B10]" />}
                className="w-full sm:w-auto uppercase tracking-wider font-black px-8 py-3.5 shadow-[0_0_25px_rgba(199,243,107,0.3)]"
              >
                START AUCTION
              </Button>
            </div>
          </section>
        )}

        {/* DUAL OPTION CARDS (Option A: CREATE ROOM vs Option B: JOIN ROOM) */}
        <div className="mb-12">
          {/* Card Selector Navigation */}
          <div className="flex items-center gap-3 mb-6">
            <button
              onClick={() => {
                setActiveTab('create');
                setErrorMessage(null);
              }}
              className={`flex-1 sm:flex-initial px-6 py-3 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 ${
                activeTab === 'create'
                  ? 'bg-[#C7F36B] text-[#090B10] shadow-[0_0_20px_rgba(199,243,107,0.3)]'
                  : 'bg-[#141821] text-[#929BAA] hover:text-[#F8FAFC] border border-[#242D3D]'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>OPTION A — CREATE ROOM</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('join');
                setErrorMessage(null);
              }}
              className={`flex-1 sm:flex-initial px-6 py-3 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 ${
                activeTab === 'join'
                  ? 'bg-[#C7F36B] text-[#090B10] shadow-[0_0_20px_rgba(199,243,107,0.3)]'
                  : 'bg-[#141821] text-[#929BAA] hover:text-[#F8FAFC] border border-[#242D3D]'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>OPTION B — JOIN ROOM</span>
            </button>
          </div>

          {/* OPTION A: CREATE ROOM PANEL */}
          {activeTab === 'create' && (
            <div className="rounded-3xl bg-[#141821] border border-[#242D3D] p-6 sm:p-8 shadow-xl">
              <div className="mb-6 pb-4 border-b border-[#242D3D] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-[#F8FAFC] uppercase tracking-tight flex items-center gap-2">
                    <PlusCircle className="w-5 h-5 text-[#C7F36B]" />
                    <span>Create Private Auction Room</span>
                  </h2>
                  <p className="text-xs text-[#929BAA] mt-0.5">
                    Configure your game rules, starting virtual purse, and invite friends via custom room code.
                  </p>
                </div>
                <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded-full bg-[#1C2330] text-[#929BAA] border border-[#242D3D]">
                  HOST CONTROLS
                </span>
              </div>

              <form onSubmit={handleCreateRoom} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Host Name Input */}
                  <div>
                    <label className="text-xs font-mono uppercase text-[#929BAA] block mb-1.5 flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#C7F36B]" />
                      <span>Host Manager Name *</span>
                    </label>
                    <input
                      type="text"
                      value={hostName}
                      onChange={(e) => setHostName(e.target.value)}
                      required
                      placeholder="e.g. AuctioneerPro"
                      className="w-full px-4 py-3 bg-[#090B10] border border-[#242D3D] rounded-xl text-sm text-[#F8FAFC] placeholder-[#929BAA]/50 focus:outline-none focus:border-[#C7F36B] transition-colors"
                    />
                  </div>

                  {/* Room Name Input */}
                  <div>
                    <label className="text-xs font-mono uppercase text-[#929BAA] block mb-1.5 flex items-center gap-1.5">
                      <Settings2 className="w-3.5 h-3.5 text-[#C7F36B]" />
                      <span>Room Name *</span>
                    </label>
                    <input
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      required
                      placeholder="e.g. Premier Clash 2026"
                      className="w-full px-4 py-3 bg-[#090B10] border border-[#242D3D] rounded-xl text-sm text-[#F8FAFC] placeholder-[#929BAA]/50 focus:outline-none focus:border-[#C7F36B] transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2">
                  {/* Maximum Players Selector (2-10) */}
                  <div>
                    <label className="text-xs font-mono uppercase text-[#929BAA] block mb-1.5 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#FF9F43]" />
                      <span>Max Players (2–10)</span>
                    </label>
                    <select
                      value={maxPlayers}
                      onChange={(e) => setMaxPlayers(Number(e.target.value))}
                      className="w-full px-4 py-3 bg-[#090B10] border border-[#242D3D] rounded-xl text-sm text-[#F8FAFC] font-mono focus:outline-none focus:border-[#C7F36B] cursor-pointer"
                    >
                      <option value={2}>2 Players (Heads Up)</option>
                      <option value={4}>4 Players (Mini League)</option>
                      <option value={6}>6 Players</option>
                      <option value={8}>8 Players</option>
                      <option value={10}>10 Players (Full League)</option>
                    </select>
                  </div>

                  {/* Starting Virtual Purse Setting (Default ₹120 Cr) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-mono uppercase text-[#929BAA] flex items-center gap-1.5">
                        <Coins className="w-3.5 h-3.5 text-[#C7F36B]" />
                        <span>Starting Purse</span>
                      </label>
                      <span className="font-mono font-black text-sm text-[#C7F36B]">
                        {formatCrores(virtualPurse)}
                      </span>
                    </div>
                    <select
                      value={virtualPurse}
                      onChange={(e) => setVirtualPurse(Number(e.target.value))}
                      className="w-full px-4 py-3 bg-[#090B10] border border-[#242D3D] rounded-xl text-sm text-[#F8FAFC] font-mono focus:outline-none focus:border-[#C7F36B] cursor-pointer"
                    >
                      <option value={80}>₹80.00 Cr</option>
                      <option value={100}>₹100.00 Cr</option>
                      <option value={120}>₹120.00 Cr (Demo Default)</option>
                      <option value={150}>₹150.00 Cr (High Roller)</option>
                    </select>
                  </div>

                  {/* Auction Timer Setting (Default 15 seconds) */}
                  <div>
                    <label className="text-xs font-mono uppercase text-[#929BAA] block mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#F5C451]" />
                      <span>Auction Timer</span>
                    </label>
                    <select
                      value={auctionTimer}
                      onChange={(e) => setAuctionTimer(Number(e.target.value))}
                      className="w-full px-4 py-3 bg-[#090B10] border border-[#242D3D] rounded-xl text-sm text-[#F8FAFC] font-mono focus:outline-none focus:border-[#C7F36B] cursor-pointer"
                    >
                      <option value={10}>10 Seconds (Blitz)</option>
                      <option value={15}>15 Seconds (Demo Default)</option>
                      <option value={20}>20 Seconds (Tactical)</option>
                      <option value={30}>30 Seconds (Relaxed)</option>
                    </select>
                  </div>
                </div>

                {/* Squad Limits Setting (Default 25 players) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                  <div>
                    <label className="text-xs font-mono uppercase text-[#929BAA] block mb-1.5">
                      Minimum Squad Target
                    </label>
                    <input
                      type="number"
                      min="12"
                      max="20"
                      value={minSquad}
                      onChange={(e) => setMinSquad(Number(e.target.value))}
                      className="w-full px-4 py-2.5 bg-[#090B10] border border-[#242D3D] rounded-xl text-sm text-[#F8FAFC] font-mono focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-mono uppercase text-[#929BAA] block mb-1.5">
                      Maximum Squad Target (Demo Default: 25)
                    </label>
                    <input
                      type="number"
                      min="18"
                      max="28"
                      value={maxSquad}
                      onChange={(e) => setMaxSquad(Number(e.target.value))}
                      className="w-full px-4 py-2.5 bg-[#090B10] border border-[#242D3D] rounded-xl text-sm text-[#F8FAFC] font-mono focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                </div>

                <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#242D3D]">
                  <p className="text-xs text-[#929BAA]">
                    * Configurable prototype defaults. Generates mock code and initializes simulated lobby.
                  </p>

                  <Button
                    type="submit"
                    size="lg"
                    variant="primary"
                    rightIcon={<ArrowRight className="w-5 h-5 text-[#090B10]" />}
                    className="w-full sm:w-auto uppercase tracking-wider font-black px-8"
                  >
                    CREATE ROOM
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* OPTION B: JOIN ROOM PANEL */}
          {activeTab === 'join' && (
            <div className="rounded-3xl bg-[#141821] border border-[#242D3D] p-6 sm:p-8 shadow-xl max-w-2xl mx-auto">
              <div className="text-center mb-6 pb-4 border-b border-[#242D3D]">
                <div className="w-12 h-12 rounded-2xl bg-[#C7F36B]/15 border border-[#C7F36B]/30 flex items-center justify-center mx-auto mb-3 shadow-[0_0_20px_rgba(199,243,107,0.2)]">
                  <KeyRound className="w-6 h-6 text-[#C7F36B]" />
                </div>
                <h2 className="text-2xl font-black text-[#F8FAFC] uppercase tracking-tight">
                  Join Existing Auction Room
                </h2>
                <p className="text-xs text-[#929BAA] mt-1">
                  Enter the room invitation code provided by your host to enter the lobby.
                </p>
              </div>

              <form onSubmit={handleJoinRoom} className="space-y-5">
                <div>
                  <label className="text-xs font-mono uppercase text-[#929BAA] block mb-1.5">
                    Room Code *
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={joinRoomCode}
                    onChange={(e) => {
                      setJoinRoomCode(e.target.value.toUpperCase());
                      setErrorMessage(null);
                    }}
                    placeholder="e.g. BID2026 or WARS26"
                    className="w-full px-4 py-3.5 bg-[#090B10] border border-[#242D3D] rounded-xl text-center text-lg font-mono font-black tracking-widest text-[#C7F36B] uppercase placeholder-[#929BAA]/40 focus:outline-none focus:border-[#C7F36B]"
                  />
                </div>

                <div>
                  <label className="text-xs font-mono uppercase text-[#929BAA] block mb-1.5">
                    Manager Display Name *
                  </label>
                  <input
                    type="text"
                    value={joinPlayerName}
                    onChange={(e) => setJoinPlayerName(e.target.value)}
                    required
                    placeholder="Your username"
                    className="w-full px-4 py-3 bg-[#090B10] border border-[#242D3D] rounded-xl text-sm text-[#F8FAFC] placeholder-[#929BAA]/40 focus:outline-none focus:border-[#C7F36B]"
                  />
                </div>

                {/* Quick Demo Code Test helper button */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setJoinRoomCode('BID2026');
                      setErrorMessage(null);
                    }}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-[#1C2330] border border-[#242D3D] hover:border-[#C7F36B]/60 text-xs text-[#929BAA] hover:text-[#F8FAFC] transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#C7F36B]" />
                      <span>Click to autofill recommended demo code:</span>
                    </span>
                    <span className="font-mono font-bold text-[#C7F36B]">BID2026</span>
                  </button>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  variant="primary"
                  fullWidth
                  rightIcon={<ArrowRight className="w-5 h-5 text-[#090B10]" />}
                  className="uppercase tracking-wider font-black py-3.5"
                >
                  JOIN ROOM
                </Button>
              </form>
            </div>
          )}
        </div>

        {/* FRANCHISE SELECTION AREA */}
        <section className="pt-6 border-t border-[#242D3D]">
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141821] border border-[#242D3D] text-[10px] font-mono font-bold text-[#C7F36B] uppercase mb-2">
                <Shield className="w-3 h-3" />
                <span>FRANCHISE SELECTION</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-[#F8FAFC] uppercase tracking-tight">
                Pick Your Franchise Identity
              </h2>
              <p className="text-xs text-[#929BAA] mt-0.5">
                Choose one of 10 original cricket clubs. Your selection will carry into the live auction room.
              </p>
            </div>

            {selectedFranchise && (
              <div className="flex items-center gap-3 bg-[#141821] border border-[#C7F36B]/40 px-4 py-2 rounded-2xl">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs text-white"
                  style={{ backgroundColor: selectedFranchise.primaryColor }}
                >
                  {selectedFranchise.shortName}
                </div>
                <div className="text-left">
                  <span className="text-[10px] font-mono text-[#929BAA] uppercase block">Selected Team</span>
                  <span className="text-xs font-bold text-[#F8FAFC]">{selectedFranchise.name}</span>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {franchises.map((f) => {
              const isSelected = f.id === selectedFranchiseId;
              const isClaimedByOther = !!f.claimedBy && f.claimedBy !== 'You (Selected)' && f.claimedBy !== 'AuctioneerPro (You)';
              const claimedByCurrentUser = isSelected || f.claimedBy === 'You (Selected)';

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
        </section>

        {/* Bottom CTA to Auction Demo */}
        <div className="mt-12 p-6 sm:p-8 rounded-3xl bg-[#141821] border border-[#242D3D] flex flex-col sm:flex-row items-center justify-between gap-6 text-center sm:text-left">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-[#F8FAFC] uppercase tracking-tight">
              Ready to enter the bidding war?
            </h3>
            <p className="text-xs text-[#929BAA] mt-1">
              Your room and franchise configurations are saved in local demo state.
            </p>
          </div>

          <Button
            size="lg"
            variant="primary"
            onClick={handleStartAuction}
            rightIcon={<ArrowRight className="w-5 h-5 text-[#090B10]" />}
            className="uppercase tracking-wider font-black w-full sm:w-auto px-8 shadow-[0_0_25px_rgba(199,243,107,0.3)]"
          >
            CONTINUE TO AUCTION DEMO
          </Button>
        </div>
      </main>

      <Footer />
    </div>
  );
}
