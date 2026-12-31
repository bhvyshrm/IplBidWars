'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import {
  ArrowRight,
  Bot,
  Clock,
  Layers,
  Play,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';

interface RecentRoomContext {
  code: string;
  roomName?: string;
  selectedFranchiseId?: string | null;
  playerName?: string;
}

const STORAGE_ACTIVE_ROOM_KEY = 'ipl_bidwars_room';

function normalizeCodeInput(raw: string): string {
  return raw.trim().toUpperCase().replace(/^#/, '');
}

export default function DashboardPage() {
  const router = useRouter();
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [recentRoom, setRecentRoom] = useState<RecentRoomContext | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_ACTIVE_ROOM_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<RecentRoomContext>;
      if (parsed && typeof parsed.code === 'string' && parsed.code.trim()) {
        setRecentRoom({
          code: normalizeCodeInput(parsed.code),
          roomName:
            typeof parsed.roomName === 'string' ? parsed.roomName : undefined,
          selectedFranchiseId:
            typeof parsed.selectedFranchiseId === 'string'
              ? parsed.selectedFranchiseId
              : null,
          playerName:
            typeof parsed.playerName === 'string'
              ? parsed.playerName
              : undefined,
        });
      }
    } catch {
      // Ignore unavailable/corrupt sessionStorage
    }
  }, []);

  const cleanedCode = normalizeCodeInput(roomCodeInput);

  const navigateWithCode = (pathBuilder: (code: string) => string) => {
    if (!cleanedCode) return;
    router.push(pathBuilder(cleanedCode));
  };

  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Auction Hub Hero */}
        <div className="bg-[#101520] border border-[#1E2838] rounded-3xl p-6 sm:p-8 mb-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-[#CCFF00]/10 via-transparent to-transparent pointer-events-none rounded-full blur-3xl -mr-20 -mt-20" />

          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
            <div>
              <span className="text-xs font-mono uppercase tracking-wider text-[#CCFF00] font-bold block mb-1">
                IPL BID WARS
              </span>
              <h1 className="text-2xl sm:text-4xl font-black text-white uppercase tracking-tight">
                Auction Hub
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-xl">
                Start a private multiplayer room, challenge AI franchises solo, browse the Sets A–P player catalog, or jump directly to a room&apos;s live arena, standings, or squads.
              </p>
            </div>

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

        {/* Content Layout: Left = Jump & Recent Session, Right = Game Modes */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {/* Quick Room Code Jump */}
            <section className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6">
              <h2 className="text-lg font-black text-white uppercase tracking-wide flex items-center gap-2 mb-1">
                <Search className="w-4 h-4 text-[#CCFF00]" />
                <span>Jump to Room</span>
              </h2>
              <p className="text-xs text-slate-400 mb-4">
                Enter an existing room code to open its lobby, live auction, results, or franchise rosters.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  navigateWithCode((code) => `/lobby/${encodeURIComponent(code)}`);
                }}
                className="space-y-4"
              >
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter room code"
                  className="w-full px-4 py-3 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm font-mono font-bold text-white uppercase placeholder-slate-500 focus:outline-none focus:border-[#CCFF00]"
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    disabled={!cleanedCode}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5 text-black" />}
                  >
                    Open Lobby
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={!cleanedCode}
                    onClick={() =>
                      navigateWithCode(
                        (code) => `/auction/${encodeURIComponent(code)}`
                      )
                    }
                  >
                    Live Auction
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={!cleanedCode}
                    leftIcon={<Trophy className="w-3.5 h-3.5 text-[#CCFF00]" />}
                    onClick={() =>
                      navigateWithCode(
                        (code) => `/results?roomCode=${encodeURIComponent(code)}`
                      )
                    }
                  >
                    Results
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={!cleanedCode}
                    leftIcon={<Shield className="w-3.5 h-3.5 text-sky-400" />}
                    onClick={() =>
                      navigateWithCode(
                        (code) => `/squad?roomCode=${encodeURIComponent(code)}`
                      )
                    }
                  >
                    Squad
                  </Button>
                </div>
              </form>
            </section>

            {/* Honest Recent Session Card (only populated from browser sessionStorage) */}
            <section className="space-y-3">
              <h2 className="text-lg font-black text-white uppercase tracking-wide flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#CCFF00]" />
                <span>Recent Session</span>
              </h2>

              {recentRoom ? (
                <div className="bg-[#101520] border border-[#CCFF00]/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#0A0E15] text-[#CCFF00] border border-[#1E2838] font-bold">
                        #{recentRoom.code}
                      </span>
                      <span className="text-[10px] font-mono uppercase text-slate-400">
                        Saved in this browser tab
                      </span>
                    </div>
                    <h3 className="font-extrabold text-white text-base truncate">
                      {recentRoom.roomName || `Room #${recentRoom.code}`}
                    </h3>
                    {recentRoom.playerName && (
                      <p className="text-xs text-slate-400 mt-0.5">
                        Manager: {recentRoom.playerName}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Link href={`/auction/${encodeURIComponent(recentRoom.code)}`}>
                      <Button
                        size="sm"
                        variant="primary"
                        rightIcon={<ArrowRight className="w-3.5 h-3.5 text-black" />}
                      >
                        Resume Auction
                      </Button>
                    </Link>
                    <Link
                      href={`/results?roomCode=${encodeURIComponent(recentRoom.code)}`}
                    >
                      <Button size="sm" variant="outline">
                        Results
                      </Button>
                    </Link>
                    <Link
                      href={`/squad?roomCode=${encodeURIComponent(recentRoom.code)}${
                        recentRoom.selectedFranchiseId
                          ? `&franchise=${encodeURIComponent(recentRoom.selectedFranchiseId)}`
                          : ''
                      }`}
                    >
                      <Button size="sm" variant="outline">
                        Squad
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-6 text-center">
                  <p className="text-sm font-bold text-slate-300 mb-1">
                    No recent session saved in this browser
                  </p>
                  <p className="text-xs text-slate-500">
                    Create or join a room above to save a quick resume shortcut here.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Real Game Modes (1 Col) */}
          <div className="space-y-4">
            <h2 className="text-lg font-black text-white uppercase tracking-wide flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#CCFF00]" />
              <span>Game Modes</span>
            </h2>

            <div className="bg-[#101520] border border-[#CCFF00]/40 rounded-2xl p-5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#CCFF00] bg-[#CCFF00]/15 px-2 py-0.5 rounded border border-[#CCFF00]/30 inline-block mb-2">
                LIVE MULTIPLAYER
              </span>
              <h3 className="text-base font-bold text-white mb-1">
                Multiplayer Private Room
              </h3>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                Host or join an invite-code room with real-time synchronized bidding, lobby readiness checks, and authoritative timers.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Link href="/rooms/create">
                  <Button fullWidth size="sm" variant="primary">
                    Create
                  </Button>
                </Link>
                <Link href="/rooms/join">
                  <Button fullWidth size="sm" variant="secondary">
                    Join
                  </Button>
                </Link>
              </div>
            </div>

            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400 bg-sky-500/15 px-2 py-0.5 rounded border border-sky-500/30 inline-flex items-center gap-1 mb-2">
                <Bot className="w-3 h-3" />
                <span>SINGLE PLAYER</span>
              </span>
              <h3 className="text-base font-bold text-white mb-1">
                Solo AI Arena
              </h3>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                Pick a franchise and compete against persisted AI managers across easy, medium, or hard difficulties.
              </p>
              <Link href="/single-player">
                <Button
                  fullWidth
                  size="sm"
                  variant="secondary"
                  leftIcon={<Play className="w-3.5 h-3.5 text-[#CCFF00]" />}
                >
                  Start Solo Auction
                </Button>
              </Link>
            </div>

            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-5">
              <h3 className="text-base font-bold text-white mb-1">
                Interactive Practice Demo
              </h3>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                Explore bidding controls locally without creating a room.
              </p>
              <Link href="/auction/demo">
                <Button fullWidth size="sm" variant="outline">
                  Launch Practice Demo
                </Button>
              </Link>
            </div>

            <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-1">
                <Layers className="w-4 h-4 text-[#CCFF00]" />
                <h3 className="text-base font-bold text-white">
                  Player Sets Catalog (A–P)
                </h3>
              </div>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                Inspect all official auction sets, player tiers, and base prices directly from the database catalog.
              </p>
              <Link href="/sets">
                <Button fullWidth size="sm" variant="outline">
                  Browse Sets
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
