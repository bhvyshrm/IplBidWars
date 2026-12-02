'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import {
  checkAdminSessionApi,
  loginAdminSessionApi,
  logoutAdminSessionApi,
} from '@/lib/api/players-client';
import {
  Activity,
  AlertTriangle,
  Database,
  Lock,
  LogOut,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';

interface OpsOverviewResponse {
  health: {
    ok: boolean;
    status: string;
    database: string;
    dbLatencyMs: number;
    playersCount: number;
    uptimeSec: number;
    timestamp: string;
  };
  rooms: {
    total: number;
    active: number;
    multiplayer: number;
    singlePlayer: number;
  };
  auctions: {
    total: number;
    active: number;
    completed: number;
    totalPlayersSold: number;
    totalPlayersUnsold: number;
  };
  telemetry: {
    eventCounts: Record<string, number>;
    aiFailures: number;
    applicationErrors: number;
    recentErrors: {
      id: string;
      eventType: string;
      severity: string;
      gameMode: string | null;
      aiDifficulty: string | null;
      roomId: string | null;
      auctionSessionId: string | null;
      message: string;
      createdAt: string;
    }[];
  };
  feedback: {
    id: string;
    category: string;
    description: string;
    roomCode: string | null;
    gameMode: string | null;
    status: string;
    createdAt: string;
  }[];
}

export default function AdminOpsDashboardPage() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [opsData, setOpsData] = useState<OpsOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/admin/ops', { cache: 'no-store' });
      if (res.status === 401) {
        setIsAdmin(false);
        setOpsData(null);
        return;
      }
      if (!res.ok) {
        throw new Error('Failed to load operational telemetry.');
      }
      const data = (await res.json()) as OpsOverviewResponse;
      setOpsData(data);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to fetch operations data.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAdminSessionApi()
      .then((res) => {
        const authed = Boolean(res.authenticated);
        setIsAdmin(authed);
        if (authed) {
          void loadOverview();
        }
      })
      .catch(() => {
        setIsAdmin(false);
      });
  }, [loadOverview]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAuthenticating(true);
    setAuthError(null);
    try {
      const res = await loginAdminSessionApi(adminKeyInput);
      if (!res.authenticated) {
        setAuthError('Invalid administrator access key.');
        return;
      }
      setIsAdmin(true);
      setAdminKeyInput('');
      await loadOverview();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdminSessionApi();
    setIsAdmin(false);
    setOpsData(null);
  };

  const handleFeedbackStatus = async (
    feedbackId: string,
    status: 'new' | 'reviewed' | 'resolved'
  ) => {
    const res = await fetch('/api/admin/ops', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feedbackId, status }),
    });
    if (res.ok) {
      await loadOverview();
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#101C32] text-white">
      <StadiumIllustration showCrowd={false} showPitch={false} />
      <TopNavigation />

      <main className="relative z-10 flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-game font-black text-[10px] uppercase tracking-widest text-[#35C5E8]">
              PROTECTED OPERATIONS CONSOLE
            </span>
            <h1 className="font-display text-3xl sm:text-4xl uppercase tracking-wide text-white">
              SYSTEM HEALTH &amp; LIVE OPERATIONS
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin/players"
              className="arcade-btn arcade-btn-dark px-3.5 py-2 text-xs"
            >
              PLAYER POOL ADMIN
            </Link>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={loadOverview}
                  disabled={isLoading}
                  className="arcade-btn arcade-btn-blue px-3.5 py-2 text-xs flex items-center gap-1.5"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  />
                  <span>REFRESH</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="arcade-btn arcade-btn-dark px-3.5 py-2 text-xs flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#FF8138]" />
                  <span>LOCK</span>
                </button>
              </>
            )}
          </div>
        </div>

        {!isAdmin ? (
          <section className="max-w-md mx-auto game-card-elevated p-6 border-2 border-[#35C5E8]/50 space-y-4">
            <div className="flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-[#FFC94A]" />
              <h2 className="font-game font-black text-sm uppercase text-white">
                Administrator Sign-In Required
              </h2>
            </div>
            <p className="text-xs text-white/70">
              Enter the server administrator access key to inspect read-only database health, error logs, session aggregates, and user feedback.
            </p>
            <form onSubmit={handleLogin} className="space-y-3">
              <input
                type="password"
                value={adminKeyInput}
                onChange={(e) => setAdminKeyInput(e.target.value)}
                placeholder="ADMIN_ACCESS_KEY"
                className="w-full rounded-xl bg-[#071B35] border border-white/20 px-3 py-2.5 text-sm text-white"
              />
              {authError && (
                <p className="text-xs text-[#FF8138]">{authError}</p>
              )}
              <button
                type="submit"
                disabled={isAuthenticating}
                className="arcade-btn arcade-btn-green w-full py-2.5 text-xs font-black"
              >
                {isAuthenticating ? 'VERIFYING...' : 'UNLOCK OPS DASHBOARD'}
              </button>
            </form>
          </section>
        ) : opsData ? (
          <>
            {/* Top Status Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="game-card p-4 border border-white/15">
                <div className="flex items-center justify-between text-xs text-white/60 mb-1">
                  <span className="font-game uppercase">Database Health</span>
                  <Database className="w-4 h-4 text-[#B8F34A]" />
                </div>
                <div className="font-display text-2xl text-[#B8F34A] uppercase">
                  {opsData.health.database} ({opsData.health.dbLatencyMs}ms)
                </div>
                <p className="text-[11px] text-white/60 font-numbers">
                  Catalog: {opsData.health.playersCount} players • Uptime: {opsData.health.uptimeSec}s
                </p>
              </div>

              <div className="game-card p-4 border border-white/15">
                <div className="flex items-center justify-between text-xs text-white/60 mb-1">
                  <span className="font-game uppercase">Rooms Overview</span>
                  <Users className="w-4 h-4 text-[#35C5E8]" />
                </div>
                <div className="font-numbers font-black text-2xl text-white">
                  {opsData.rooms.active} Active{' '}
                  <span className="text-sm text-white/50">
                    / {opsData.rooms.total} Total
                  </span>
                </div>
                <p className="text-[11px] text-white/60 font-numbers">
                  MP: {opsData.rooms.multiplayer} • Solo AI: {opsData.rooms.singlePlayer}
                </p>
              </div>

              <div className="game-card p-4 border border-white/15">
                <div className="flex items-center justify-between text-xs text-white/60 mb-1">
                  <span className="font-game uppercase">Auction Lifecycle</span>
                  <Activity className="w-4 h-4 text-[#FFC94A]" />
                </div>
                <div className="font-numbers font-black text-2xl text-[#FFC94A]">
                  {opsData.auctions.active} Live • {opsData.auctions.completed} Done
                </div>
                <p className="text-[11px] text-white/60 font-numbers">
                  Sold: {opsData.auctions.totalPlayersSold} • Unsold: {opsData.auctions.totalPlayersUnsold}
                </p>
              </div>

              <div className="game-card p-4 border border-white/15">
                <div className="flex items-center justify-between text-xs text-white/60 mb-1">
                  <span className="font-game uppercase">Error Counters</span>
                  <AlertTriangle className="w-4 h-4 text-[#FF8138]" />
                </div>
                <div className="font-numbers font-black text-2xl text-white">
                  AI: {opsData.telemetry.aiFailures} • API: {opsData.telemetry.applicationErrors}
                </div>
                <p className="text-[11px] text-white/60 font-game">
                  Zero-secret structured telemetry
                </p>
              </div>
            </div>

            {/* Recent Errors & User Feedback */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="game-card p-4 border border-white/15 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-game font-black text-xs uppercase text-[#FF8138] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    Recent Warnings &amp; Error Events ({opsData.telemetry.recentErrors.length})
                  </h2>
                </div>
                {opsData.telemetry.recentErrors.length === 0 ? (
                  <p className="text-xs text-white/55 py-6 text-center">
                    No operational warnings or error events recorded.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {opsData.telemetry.recentErrors.map((err) => (
                      <div
                        key={err.id}
                        className="rounded-xl bg-[#071B35] border border-white/10 p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#FF8138] text-[10px]">
                            {err.eventType} ({err.severity})
                          </span>
                          <span className="font-numbers text-[10px] text-white/45">
                            {new Date(err.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-white/80 text-[11px]">{err.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="game-card p-4 border border-white/15 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-game font-black text-xs uppercase text-[#35C5E8] flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4" />
                    User Feedback Inbox ({opsData.feedback.length})
                  </h2>
                </div>
                {opsData.feedback.length === 0 ? (
                  <p className="text-xs text-white/55 py-6 text-center">
                    No user feedback reports submitted yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {opsData.feedback.map((fb) => (
                      <div
                        key={fb.id}
                        className="rounded-xl bg-[#071B35] border border-white/10 p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-[#35C5E8]/15 text-[#35C5E8] font-game font-bold text-[10px] uppercase">
                              {fb.category.replace('_', ' ')}
                            </span>
                            {fb.roomCode && (
                              <span className="font-numbers text-[10px] text-[#FFC94A]">
                                #{fb.roomCode}
                              </span>
                            )}
                          </div>
                          <select
                            aria-label={`Triage status for feedback ${fb.id}`}
                            value={fb.status}
                            onChange={(e) =>
                              handleFeedbackStatus(
                                fb.id,
                                e.target.value as 'new' | 'reviewed' | 'resolved'
                              )
                            }
                            className="bg-[#101C32] border border-white/15 rounded px-1.5 py-0.5 text-[10px] font-game text-white"
                          >
                            <option value="new">New</option>
                            <option value="reviewed">Reviewed</option>
                            <option value="resolved">Resolved</option>
                          </select>
                        </div>
                        <p className="text-white/85 leading-snug">{fb.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        ) : (
          <div className="py-12 text-center text-sm text-white/60">
            Loading operations overview...
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
