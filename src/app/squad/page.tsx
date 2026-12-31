'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { StatCard } from '@/components/ui/StatCard';
import { SquadCompositionBar } from '@/components/squad/SquadCompositionBar';
import { SquadRosterTable } from '@/components/squad/SquadRosterTable';
import { fetchAuctionSessionApi, RoomApiError } from '@/lib/api/rooms-client';
import type { PublicAuctionSessionSnapshot } from '@/lib/services/auction-service';
import { deriveFranchiseSquadSummary } from '@/lib/session-summary';
import { formatCrores } from '@/lib/utils';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Coins,
  Gavel,
  Loader2,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  TrendingDown,
  Users,
} from 'lucide-react';

function normalizeCodeInput(raw: string | null | undefined): string {
  return (raw ?? '').trim().toUpperCase().replace(/^#/, '');
}

function SquadManagementContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = normalizeCodeInput(searchParams?.get('roomCode'));
  const franchiseParam = searchParams?.get('franchise')?.trim().toLowerCase() || '';

  const [lookupInput, setLookupInput] = useState(roomCode);
  const [selectedFranchiseId, setSelectedFranchiseId] = useState(franchiseParam);
  const [session, setSession] = useState<PublicAuctionSessionSnapshot | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    setLookupInput(roomCode);
  }, [roomCode]);

  useEffect(() => {
    if (franchiseParam) {
      setSelectedFranchiseId(franchiseParam);
    }
  }, [franchiseParam]);

  const loadSession = useCallback(async () => {
    if (!roomCode) {
      setSession(null);
      setErrorMessage(null);
      setErrorCode(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setErrorCode(null);
    try {
      const res = await fetchAuctionSessionApi(roomCode);
      if (!res.initialized || !res.session) {
        setSession(null);
        setErrorCode('AUCTION_NOT_INITIALIZED');
        setErrorMessage(
          `Room #${roomCode} has not started an auction session yet.`
        );
        return;
      }
      setSession(res.session);
      setSelectedFranchiseId((prev) => {
        if (
          prev &&
          res.session!.franchises.some(
            (f) => f.franchiseId.toLowerCase() === prev.toLowerCase()
          )
        ) {
          return prev;
        }
        return (
          res.session!.humanFranchiseId ??
          res.session!.franchises[0]?.franchiseId ??
          ''
        );
      });
    } catch (err) {
      setSession(null);
      if (err instanceof RoomApiError) {
        setErrorCode(err.code);
        setErrorMessage(err.message);
      } else {
        setErrorCode('API_ERROR');
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to load squad data for this room.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [roomCode]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const squadSummary = useMemo(
    () =>
      session
        ? deriveFranchiseSquadSummary(session, selectedFranchiseId)
        : null,
    [session, selectedFranchiseId]
  );

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeCodeInput(lookupInput);
    if (!cleaned) return;
    router.push(`/squad?roomCode=${encodeURIComponent(cleaned)}`);
  };

  const handleFranchiseChange = (nextFranchiseId: string) => {
    setSelectedFranchiseId(nextFranchiseId);
    if (roomCode) {
      router.replace(
        `/squad?roomCode=${encodeURIComponent(roomCode)}&franchise=${encodeURIComponent(nextFranchiseId)}`
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Room lookup state when no roomCode is provided */}
        {!roomCode && (
          <div className="max-w-2xl mx-auto bg-[#101520] border border-[#1E2838] rounded-3xl p-6 sm:p-10 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#182313] border border-[#CCFF00]/40 mx-auto mb-4 flex items-center justify-center">
              <Shield className="w-8 h-8 text-[#CCFF00]" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight mb-2">
              Squad Management
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto mb-6">
              Enter your room code to inspect real franchise rosters, remaining purse, and overseas capacity for an authenticated auction session.
            </p>

            <form
              onSubmit={handleLookupSubmit}
              className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto mb-6"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
                  placeholder="Enter room code"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm font-mono font-bold text-white uppercase placeholder-slate-500 focus:outline-none focus:border-[#CCFF00]"
                />
              </div>
              <Button type="submit" size="md" variant="primary">
                Load Squad
              </Button>
            </form>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-[#1E2838]">
              <Link href="/rooms">
                <Button size="sm" variant="secondary" leftIcon={<Users className="w-4 h-4" />}>
                  Multiplayer Rooms
                </Button>
              </Link>
              <Link href="/single-player">
                <Button size="sm" variant="secondary" leftIcon={<Bot className="w-4 h-4 text-sky-400" />}>
                  Solo AI Arena
                </Button>
              </Link>
              <Link href="/auction/demo">
                <Button size="sm" variant="outline" leftIcon={<RotateCcw className="w-4 h-4 text-[#CCFF00]" />}>
                  Practice Demo
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Loading state */}
        {roomCode && isLoading && (
          <div className="max-w-lg mx-auto bg-[#101520] border border-[#1E2838] rounded-3xl p-10 text-center">
            <Loader2 className="w-8 h-8 text-[#CCFF00] animate-spin mx-auto mb-3" />
            <p className="text-sm font-mono text-slate-300">
              Loading franchise rosters for #{roomCode}...
            </p>
          </div>
        )}

        {/* Auth / Not-Found / Uninitialized Error State */}
        {roomCode && !isLoading && (errorMessage || !session || !squadSummary) && (
          <div className="max-w-xl mx-auto bg-[#101520] border border-rose-500/40 rounded-3xl p-6 sm:p-8 text-center">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
            <h1 className="text-2xl font-black text-white uppercase mb-2">
              Squad Unavailable
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mb-6">
              {errorMessage || `Unable to load squad data for room #${roomCode}.`}
            </p>

            <form
              onSubmit={handleLookupSubmit}
              className="flex flex-col sm:flex-row gap-2 max-w-sm mx-auto mb-6"
            >
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
                placeholder="Try another room code"
                className="flex-1 px-3.5 py-2 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-xs font-mono font-bold text-white uppercase focus:outline-none focus:border-[#CCFF00]"
              />
              <Button type="submit" size="sm" variant="secondary">
                Lookup
              </Button>
            </form>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {(errorCode === 'UNAUTHORIZED' ||
                errorCode === 'AUCTION_NOT_INITIALIZED') && (
                <Link href={`/lobby/${encodeURIComponent(roomCode)}`}>
                  <Button size="sm" variant="primary" rightIcon={<ArrowRight className="w-4 h-4 text-black" />}>
                    Open Lobby #{roomCode}
                  </Button>
                </Link>
              )}
              <Link href="/rooms">
                <Button size="sm" variant="secondary">
                  Browse Rooms
                </Button>
              </Link>
              <Link href="/single-player">
                <Button size="sm" variant="outline">
                  Solo AI Arena
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Real Franchise Roster View */}
        {roomCode && !isLoading && session && squadSummary && (
          <>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#CCFF00]/15 text-[#CCFF00] border border-[#CCFF00]/30">
                    ROOM #{session.roomCode}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    {session.roomName}
                  </span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
                  Squad Management
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Inspect live roster allocations, overseas depth, and purse efficiency across all teams in this room.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-mono uppercase text-slate-400 hidden sm:inline">
                  Select Team:
                </span>
                <select
                  aria-label="Select franchise"
                  value={squadSummary.franchise.franchiseId}
                  onChange={(e) => handleFranchiseChange(e.target.value)}
                  className="px-4 py-2.5 bg-[#101520] border border-[#1E2838] rounded-xl text-sm font-bold text-white focus:outline-none focus:border-[#CCFF00] cursor-pointer"
                >
                  {session.franchises.map((f) => (
                    <option key={f.franchiseId} value={f.franchiseId}>
                      {f.name} ({f.shortName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-[#101520] border border-[#1E2838] rounded-3xl p-6 sm:p-7 mb-8 relative overflow-hidden">
              <div
                className="absolute top-0 right-0 w-80 h-80 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20 opacity-20"
                style={{ backgroundColor: squadSummary.franchise.primaryColor }}
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
                <div className="flex items-center gap-4">
                  <div
                    className="w-16 h-16 rounded-2xl flex items-center justify-center font-black text-xl shadow-xl"
                    style={{
                      backgroundColor: squadSummary.franchise.primaryColor,
                      color: squadSummary.franchise.textColor || '#FFFFFF',
                    }}
                  >
                    {squadSummary.franchise.shortName}
                  </div>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-black text-white uppercase">
                      {squadSummary.franchise.name}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Manager: <strong className="text-slate-200">{squadSummary.franchise.managerName}</strong>
                      {squadSummary.franchise.isAi ? ' (AI)' : ''} • Home Ground:{' '}
                      {squadSummary.franchise.homeGround}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <Link
                    href={`/results?roomCode=${encodeURIComponent(session.roomCode)}`}
                  >
                    <Button size="sm" variant="secondary">
                      View Results
                    </Button>
                  </Link>
                  <Link
                    href={
                      session.gameMode === 'single_player'
                        ? `/single-player/${encodeURIComponent(session.roomCode)}`
                        : `/auction/${encodeURIComponent(session.roomCode)}`
                    }
                  >
                    <Button size="sm" variant="primary" leftIcon={<Gavel className="w-4 h-4 text-black" />}>
                      Return to Arena
                    </Button>
                  </Link>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <StatCard
                label="Remaining Purse"
                value={formatCrores(squadSummary.remainingPurse)}
                subValue="Available for bids"
                accentColor="#CCFF00"
                icon={<Coins className="w-4 h-4" />}
              />
              <StatCard
                label="Total Spent"
                value={formatCrores(squadSummary.totalSpent)}
                subValue={`${squadSummary.squadPlayers.length} Players Acquired`}
                icon={<TrendingDown className="w-4 h-4" />}
              />
              <StatCard
                label="Roster Fill"
                value={`${squadSummary.squadPlayers.length} / ${squadSummary.franchise.totalSlots}`}
                subValue={`${squadSummary.remainingSlots} open roster slots`}
                icon={<Users className="w-4 h-4" />}
              />
              <StatCard
                label="Avg. Purse per Slot"
                value={formatCrores(squadSummary.avgRemainingPerSlot)}
                subValue="Average buying capacity"
                accentColor="#38BDF8"
                icon={<Sparkles className="w-4 h-4" />}
              />
            </div>

            <div className="mb-8">
              <SquadCompositionBar
                players={squadSummary.squadPlayers}
                totalSlots={squadSummary.franchise.totalSlots}
                maxOverseas={squadSummary.franchise.maxOverseas}
              />
            </div>

            <div className="mb-8">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-black text-white uppercase tracking-wide flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#CCFF00]" />
                  <span>Drafted Player Roster</span>
                </h3>
                <span className="text-xs font-mono text-slate-400">
                  {squadSummary.squadPlayers.length} Confirmed Signings
                </span>
              </div>

              <SquadRosterTable players={squadSummary.squadPlayers} />
            </div>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function SquadManagementPage() {
  return (
    <Suspense fallback={<div className="min-h-screen stadium-bg" />}>
      <SquadManagementContent />
    </Suspense>
  );
}
