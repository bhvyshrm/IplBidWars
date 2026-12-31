'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { RoleBadge, OverseasBadge } from '@/components/ui/Badge';
import { fetchAuctionSessionApi, RoomApiError } from '@/lib/api/rooms-client';
import type { PublicAuctionSessionSnapshot } from '@/lib/services/auction-service';
import { deriveAuctionResultsSummary } from '@/lib/session-summary';
import { formatCrores } from '@/lib/utils';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Loader2,
  RotateCcw,
  Search,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';

function normalizeCodeInput(raw: string | null | undefined): string {
  return (raw ?? '').trim().toUpperCase().replace(/^#/, '');
}

function AuctionResultsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = normalizeCodeInput(searchParams?.get('roomCode'));

  const [lookupInput, setLookupInput] = useState(roomCode);
  const [activeTab, setActiveTab] = useState<'standings' | 'unsold'>('standings');
  const [session, setSession] = useState<PublicAuctionSessionSnapshot | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    setLookupInput(roomCode);
  }, [roomCode]);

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
            : 'Unable to load auction results for this room.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [roomCode]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const summary = useMemo(
    () => (session ? deriveAuctionResultsSummary(session) : null),
    [session]
  );

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeCodeInput(lookupInput);
    if (!cleaned) return;
    router.push(`/results?roomCode=${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Room lookup state when no roomCode is provided */}
        {!roomCode && (
          <div className="max-w-2xl mx-auto bg-[#101520] border border-[#1E2838] rounded-3xl p-6 sm:p-10 text-center">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#CCFF00] to-[#84CC16] p-0.5 mx-auto mb-4 flex items-center justify-center">
              <div className="w-full h-full bg-[#080B10] rounded-[14px] flex items-center justify-center">
                <Trophy className="w-8 h-8 text-[#CCFF00]" />
              </div>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight mb-2">
              Auction Draft Results
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto mb-6">
              Enter your room code to inspect real standings, spending records, and the unsold player pool from an authenticated session.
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
                Load Results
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
              Loading auction results for #{roomCode}...
            </p>
          </div>
        )}

        {/* Auth / Not-Found / Uninitialized Error State */}
        {roomCode && !isLoading && (errorMessage || !session || !summary) && (
          <div className="max-w-xl mx-auto bg-[#101520] border border-rose-500/40 rounded-3xl p-6 sm:p-8 text-center">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
            <h1 className="text-2xl font-black text-white uppercase mb-2">
              Results Unavailable
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mb-6">
              {errorMessage || `Unable to load auction data for room #${roomCode}.`}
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

        {/* Real Session Results */}
        {roomCode && !isLoading && session && summary && (
          <>
            <div className="bg-[#101520] border-2 border-[#CCFF00]/40 rounded-3xl p-6 sm:p-10 mb-8 text-center relative overflow-hidden shadow-[0_0_60px_rgba(204,255,0,0.12)]">
              <div className="absolute inset-0 bg-radial from-[#CCFF00]/10 via-transparent to-transparent pointer-events-none" />

              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#CCFF00] to-[#84CC16] p-0.5 mx-auto mb-4 flex items-center justify-center shadow-[0_0_30px_rgba(204,255,0,0.35)]">
                <div className="w-full h-full bg-[#080B10] rounded-[14px] flex items-center justify-center">
                  <Trophy className="w-8 h-8 text-[#CCFF00]" />
                </div>
              </div>

              <div className="inline-block px-3 py-1 rounded-full bg-[#CCFF00]/15 border border-[#CCFF00]/40 text-[#CCFF00] font-mono font-bold text-xs uppercase tracking-widest mb-2">
                {session.status === 'completed'
                  ? 'TOURNAMENT DRAFT COMPLETE'
                  : 'LIVE AUCTION SNAPSHOT'}
              </div>

              <h1 className="text-3xl sm:text-5xl font-black text-white uppercase tracking-tight mb-2">
                {session.roomName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto mb-6">
                Room <span className="font-mono text-[#CCFF00]">#{session.roomCode}</span> •{' '}
                {summary.standings.length} franchises • {summary.totalSoldPlayers} players sold •{' '}
                {formatCrores(summary.totalSpent)} total spent
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href={
                    session.gameMode === 'single_player'
                      ? `/single-player/${encodeURIComponent(session.roomCode)}`
                      : `/auction/${encodeURIComponent(session.roomCode)}`
                  }
                >
                  <Button size="md" variant="secondary" leftIcon={<RotateCcw className="w-4 h-4 text-[#CCFF00]" />}>
                    Return to Arena
                  </Button>
                </Link>
                <Link href="/dashboard">
                  <Button size="md" variant="primary" rightIcon={<ArrowRight className="w-4 h-4 text-black" />}>
                    Auction Hub
                  </Button>
                </Link>
              </div>
            </div>

            {/* Record Cards Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-4 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block mb-1">
                    Most Expensive Signee
                  </span>
                  <h3 className="font-extrabold text-white text-base leading-tight">
                    {summary.records.mostExpensiveSignee?.playerName ?? '—'}
                  </h3>
                  <span className="text-xs text-slate-400 mt-0.5 block">
                    {summary.records.mostExpensiveSignee?.franchiseName ?? 'No sales yet'}
                  </span>
                </div>
                <div className="mt-4 pt-3 border-t border-[#1E2838] flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-mono">Contract</span>
                  <span className="font-mono font-black text-[#CCFF00] text-lg">
                    {summary.records.mostExpensiveSignee
                      ? formatCrores(summary.records.mostExpensiveSignee.amount)
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-4 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block mb-1">
                    Highest Overseas Purchase
                  </span>
                  <h3 className="font-extrabold text-white text-base leading-tight">
                    {summary.records.highestOverseasPurchase?.playerName ?? '—'}
                  </h3>
                  <span className="text-xs text-slate-400 mt-0.5 block">
                    {summary.records.highestOverseasPurchase?.franchiseName ?? 'No overseas sales yet'}
                  </span>
                </div>
                <div className="mt-4 pt-3 border-t border-[#1E2838] flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-mono">Contract</span>
                  <span className="font-mono font-black text-[#CCFF00] text-lg">
                    {summary.records.highestOverseasPurchase
                      ? formatCrores(summary.records.highestOverseasPurchase.amount)
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-4 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block mb-1">
                    Most Players Acquired
                  </span>
                  <h3 className="font-extrabold text-white text-base leading-tight">
                    {summary.records.mostPlayersAcquired?.franchiseName ?? '—'}
                  </h3>
                  <span className="text-xs text-slate-400 mt-0.5 block">
                    {summary.records.mostPlayersAcquired
                      ? `${formatCrores(summary.records.mostPlayersAcquired.spent)} spent`
                      : 'No sales yet'}
                  </span>
                </div>
                <div className="mt-4 pt-3 border-t border-[#1E2838] flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-mono">Signed</span>
                  <span className="font-mono font-black text-[#CCFF00] text-lg">
                    {summary.records.mostPlayersAcquired
                      ? `${summary.records.mostPlayersAcquired.count}`
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="bg-[#101520] border border-[#1E2838] rounded-2xl p-4 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block mb-1">
                    Biggest Remaining Purse
                  </span>
                  <h3 className="font-extrabold text-white text-base leading-tight">
                    {summary.records.biggestRemainingPurse?.franchiseName ?? '—'}
                  </h3>
                  <span className="text-xs text-slate-400 mt-0.5 block">
                    Purse Retained
                  </span>
                </div>
                <div className="mt-4 pt-3 border-t border-[#1E2838] flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-mono">Available</span>
                  <span className="font-mono font-black text-[#CCFF00] text-lg">
                    {summary.records.biggestRemainingPurse
                      ? formatCrores(summary.records.biggestRemainingPurse.amount)
                      : '—'}
                  </span>
                </div>
              </div>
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
                Franchise Final Standings ({summary.standings.length})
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
                <span>Unsold Reserve Pool ({summary.unsoldPool.length})</span>
              </button>
            </div>

            {/* Tab 1: Franchise Final Standings */}
            {activeTab === 'standings' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
                {summary.standings.map((f, idx) => (
                  <div
                    key={f.franchiseId}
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
                              className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm"
                              style={{
                                backgroundColor: f.primaryColor,
                                color: f.textColor || '#FFFFFF',
                              }}
                            >
                              {f.shortName}
                            </div>
                            <div>
                              <h3 className="font-extrabold text-white text-base leading-tight">
                                {f.name}
                              </h3>
                              <span className="text-xs text-slate-400 font-medium">
                                {f.managerName}
                                {f.isAi ? ' (AI)' : ''}
                              </span>
                            </div>
                          </div>

                          <span className="font-mono text-xs text-slate-500 font-bold">
                            #{idx + 1}
                          </span>
                        </div>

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
                              {formatCrores(f.remainingPurse)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Roster Capacity:</span>
                            <span className="font-mono text-slate-200">
                              {f.playersPurchased} / {f.totalSlots} Players ({f.overseasFilled} OS)
                            </span>
                          </div>
                        </div>

                        {f.topSignings.length > 0 && (
                          <div className="text-xs text-slate-400 mb-2">
                            <span className="text-slate-500 block mb-1">Top Signings:</span>
                            <div className="flex flex-wrap gap-1.5">
                              {f.topSignings.map((signing) => (
                                <span
                                  key={signing.playerId}
                                  className="px-2 py-0.5 rounded-md bg-[#161D2B] border border-[#1E2838] text-[11px] text-slate-300 font-medium"
                                >
                                  {signing.name} ({formatCrores(signing.price)})
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#1E2838] mt-3">
                        <Link
                          href={`/squad?roomCode=${encodeURIComponent(session.roomCode)}&franchise=${encodeURIComponent(f.franchiseId)}`}
                        >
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
                <div className="p-5 border-b border-[#1E2838] flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="font-extrabold text-white text-base">
                      Unsold Players Reserve Pool
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Players marked unsold during this session&apos;s auction rounds.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-rose-400 bg-rose-500/15 border border-rose-500/30 px-3 py-1 rounded-full">
                    {summary.unsoldPool.length} Unsold
                  </span>
                </div>

                {summary.unsoldPool.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-400">
                    No players are currently unsold in this session.
                  </div>
                ) : (
                  <div className="divide-y divide-[#1E2838]">
                    {summary.unsoldPool.map((p, idx) => (
                      <div
                        key={p.playerId}
                        className="p-4 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#080B10] border border-[#1E2838] flex items-center justify-center font-bold text-slate-400 text-xs">
                            #{idx + 1}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white text-sm">
                                {p.name}
                              </span>
                              {p.isOverseas && <OverseasBadge size="xs" />}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                              <RoleBadge role={p.role} size="xs" />
                              <span>•</span>
                              <span>{p.nationality}</span>
                              <span>•</span>
                              <span className="font-mono">Set {p.setCode}</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-[10px] font-mono uppercase text-slate-500 block">
                            Base Price
                          </span>
                          <span className="font-mono font-bold text-slate-300 text-xs">
                            {formatCrores(p.basePrice)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function AuctionResultsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen stadium-bg" />}>
      <AuctionResultsContent />
    </Suspense>
  );
}
