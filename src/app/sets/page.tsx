'use client';

import React, { useCallback, useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Layers, Sparkles } from 'lucide-react';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { SetOverviewBrowser } from '@/components/sets/SetOverviewBrowser';
import { fetchSetsOverviewApi } from '@/lib/api/sets-client';
import type {
  SetOUnsoldSummary,
  SetOverviewPlayer,
  SetOverviewSummary,
} from '@/lib/set-overview';

function SetsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = searchParams?.get('room')?.toUpperCase() || undefined;
  const initialSet = searchParams?.get('set')?.toUpperCase() || null;

  const [sets, setSets] = useState<SetOverviewSummary[]>([]);
  const [playersBySet, setPlayersBySet] = useState<
    Record<string, SetOverviewPlayer[]>
  >({});
  const [setO, setSetO] = useState<SetOUnsoldSummary>({
    code: 'O',
    name: 'Set O — Unsold Players',
    category: 'Unsold Players',
    playerTier: 'Dynamic',
    totalUnsold: 0,
    entries: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSets = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchSetsOverviewApi(roomCode, true);
      setSets(data.sets);
      setPlayersBySet(data.playersBySet ?? {});
      setSetO(data.setO);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load auction sets from database.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [roomCode]);

  useEffect(() => {
    loadSets();
  }, [loadSets]);

  const handleEnterSet = (setCode: string) => {
    if (roomCode) {
      router.push(`/auction/${roomCode}`);
    } else {
      router.push(`/single-player?set=${encodeURIComponent(setCode)}`);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white select-none">
      <StadiumIllustration showCrowd={true} showPitch={true} />
      <TopNavigation showDemoBadge={false} />

      <main className="relative z-10 flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 w-full space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href={roomCode ? `/lobby/${roomCode}` : '/'}
                className="inline-flex items-center gap-1 text-xs font-game font-bold text-white/70 hover:text-[#35C5E8]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{roomCode ? `Back to Lobby #${roomCode}` : 'Home'}</span>
              </Link>
              {roomCode && (
                <span className="px-2 py-0.5 rounded-full bg-[#35C5E8]/15 border border-[#35C5E8]/40 text-[#35C5E8] text-[10px] font-game font-black">
                  ROOM #{roomCode}
                </span>
              )}
            </div>
            <h1 className="font-display text-3xl sm:text-5xl text-white uppercase tracking-wide leading-none flex items-center gap-2.5">
              <Layers className="w-7 h-7 text-[#B8F34A] shrink-0" />
              <span>AUCTION SET OVERVIEW &amp; PREVIEW</span>
            </h1>
          </div>

          <Link
            href="/rooms"
            className="arcade-btn arcade-btn-green px-4 py-2.5 text-xs flex items-center gap-1.5 w-fit"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#071B35]" />
            <span>CREATE OR JOIN LIVE ROOM</span>
          </Link>
        </div>

        <SetOverviewBrowser
          sets={sets}
          playersBySet={playersBySet}
          setO={setO}
          mode="standalone"
          isHost={true}
          isLoading={isLoading}
          error={error}
          initialSelectedSetCode={initialSet}
          onRetry={loadSets}
          onEnterSet={handleEnterSet}
        />
      </main>

      <Footer />
    </div>
  );
}

export default function SetsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#101C32]" />}>
      <SetsPageContent />
    </Suspense>
  );
}
