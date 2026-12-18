'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  BookOpen,
  Check,
  Gavel,
  Layers,
  Loader2,
  Play,
  Shield,
  Sparkles,
  Users,
  Wallet,
  AlertCircle,
  X,
} from 'lucide-react';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { AudioControlPill } from '@/components/audio/AudioControlPill';
import { SetOverviewBrowser } from '@/components/sets/SetOverviewBrowser';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { getSavedManagerProfile } from '@/components/game/ProfileSettingsModal';
import { FRANCHISE_CATALOG, getFranchiseById } from '@/lib/franchises';
import {
  DIFFICULTY_MODE_DETAILS,
  getPublicFranchisePersonality,
} from '@/lib/ai/franchise-personalities';
import { INITIAL_PURSE_CRORES, PRE_AUCTION_RULES } from '@/lib/auction-rules';
import {
  createSinglePlayerSessionApi,
  fetchSystemHealthApi,
} from '@/lib/api/single-player-client';
import { fetchSetsOverviewApi } from '@/lib/api/sets-client';
import type {
  SetOUnsoldSummary,
  SetOverviewPlayer,
  SetOverviewSummary,
} from '@/lib/set-overview';
import {
  ALLOWED_AI_OPPONENT_COUNTS,
  type AiDifficultyOption,
  type AllowedAiOpponentCount,
} from '@/lib/validation/single-player';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface SavedSoloSessionEntry {
  code: string;
  franchiseId: string;
  aiOpponentCount: number;
  difficulty: AiDifficultyOption;
  createdAt: string;
}

const SOLO_SESSIONS_STORAGE_KEY = 'ipl_bidwars_sp_sessions';

const DIFFICULTY_OPTIONS: {
  id: AiDifficultyOption;
  label: string;
  desc: string;
  accent: string;
}[] = [
  {
    id: 'easy',
    label: DIFFICULTY_MODE_DETAILS.easy.label,
    desc: 'Relaxed AI bidding',
    accent: DIFFICULTY_MODE_DETAILS.easy.accent,
  },
  {
    id: 'medium',
    label: DIFFICULTY_MODE_DETAILS.medium.label,
    desc: 'Balanced tactics',
    accent: DIFFICULTY_MODE_DETAILS.medium.accent,
  },
  {
    id: 'hard',
    label: DIFFICULTY_MODE_DETAILS.hard.label,
    desc: 'Cutthroat pro AI',
    accent: DIFFICULTY_MODE_DETAILS.hard.accent,
  },
];

export default function SinglePlayerSetupPage() {
  const router = useRouter();
  const { playSound, unlockAudio } = useAudio();

  const [playerName, setPlayerName] = useState('Captain');
  const [selectedFranchiseId, setSelectedFranchiseId] = useState('csk');
  const [aiOpponentCount, setAiOpponentCount] =
    useState<AllowedAiOpponentCount>(3);
  const [difficulty, setDifficulty] = useState<AiDifficultyOption>('medium');
  const [rulesAcknowledged, setRulesAcknowledged] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dbReadiness, setDbReadiness] = useState<{
    checked: boolean;
    checking: boolean;
    waking: boolean;
    ok: boolean;
    dbStatus: string | null;
    diagnosticCategory: string | null;
    message: string | null;
  }>({
    checked: false,
    checking: true,
    waking: false,
    ok: true,
    dbStatus: null,
    diagnosticCategory: null,
    message: null,
  });
  const wakeAutoRetryRef = useRef(0);
  const wakeRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [setsError, setSetsError] = useState<string | null>(null);
  const [savedSessions, setSavedSessions] = useState<SavedSoloSessionEntry[]>(
    []
  );

  // Modals / Sheets
  const [showSetsModal, setShowSetsModal] = useState(false);
  const [showPersonalitiesModal, setShowPersonalitiesModal] = useState(false);
  const [showRulesSheet, setShowRulesSheet] = useState(false);
  const [setsOverview, setSetsOverview] = useState<SetOverviewSummary[]>([]);
  const [playersBySet, setPlayersBySet] = useState<
    Record<string, SetOverviewPlayer[]>
  >({});
  const [setOOverview, setSetOOverview] = useState<SetOUnsoldSummary>({
    code: 'O',
    name: 'Set O — Unsold Players',
    category: 'Unsold Players',
    playerTier: 'Dynamic',
    totalUnsold: 0,
    entries: [],
  });
  const [isLoadingSets, setIsLoadingSets] = useState(false);

  const refreshDatabaseReadiness = useCallback(async (forceRefresh: boolean) => {
    if (wakeRetryTimerRef.current) {
      clearTimeout(wakeRetryTimerRef.current);
      wakeRetryTimerRef.current = null;
    }
    setDbReadiness((prev) => ({ ...prev, checking: true }));
    try {
      const health = await fetchSystemHealthApi(forceRefresh);
      if (health.ok) {
        wakeAutoRetryRef.current = 0;
        setDbReadiness({
          checked: true,
          checking: false,
          waking: false,
          ok: true,
          dbStatus: health.dbStatus ?? 'DB_READY',
          diagnosticCategory: health.diagnosticCategory ?? 'READY',
          message: null,
        });
        setErrorMessage(null);
        return true;
      }

      const isWakingOrRetryable =
        health.dbStatus === 'DB_COMPUTE_WAKING' ||
        (health.retryable === true &&
          health.dbStatus !== 'DATABASE_URL_INVALID' &&
          health.dbStatus !== 'DB_QUOTA_EXCEEDED' &&
          health.dbStatus !== 'DB_SCHEMA_NOT_READY');

      if (isWakingOrRetryable && wakeAutoRetryRef.current < 2) {
        const nextRetry = wakeAutoRetryRef.current + 1;
        wakeAutoRetryRef.current = nextRetry;
        setDbReadiness({
          checked: true,
          checking: false,
          waking: true,
          ok: false,
          dbStatus: health.dbStatus ?? 'DB_COMPUTE_WAKING',
          diagnosticCategory: health.diagnosticCategory ?? health.readinessCode,
          message:
            'Waking auction database from idle sleep — reconnecting automatically...',
        });
        wakeRetryTimerRef.current = setTimeout(() => {
          void refreshDatabaseReadiness(true);
        }, nextRetry * 2000);
        return false;
      }

      setDbReadiness({
        checked: true,
        checking: false,
        waking: false,
        ok: false,
        dbStatus: health.dbStatus ?? null,
        diagnosticCategory: health.diagnosticCategory ?? health.readinessCode,
        message: health.message,
      });
      return false;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to check database readiness. Please retry.';
      if (wakeAutoRetryRef.current < 2) {
        const nextRetry = wakeAutoRetryRef.current + 1;
        wakeAutoRetryRef.current = nextRetry;
        setDbReadiness({
          checked: true,
          checking: false,
          waking: true,
          ok: false,
          dbStatus: 'DB_COMPUTE_WAKING',
          diagnosticCategory: 'DB_CONNECTION_FAILED',
          message:
            'Reconnecting to auction database — retrying automatically...',
        });
        wakeRetryTimerRef.current = setTimeout(() => {
          void refreshDatabaseReadiness(true);
        }, nextRetry * 2000);
        return false;
      }
      setDbReadiness({
        checked: true,
        checking: false,
        waking: false,
        ok: false,
        dbStatus: 'DB_CONNECTION_FAILED',
        diagnosticCategory: 'DB_CONNECTION_FAILED',
        message: msg,
      });
      return false;
    }
  }, []);

  useEffect(() => {
    const profile = getSavedManagerProfile();
    if (profile.managerName) {
      setPlayerName(profile.managerName);
    }
    if (getFranchiseById(profile.favoriteFranchiseId)) {
      setSelectedFranchiseId(profile.favoriteFranchiseId);
    }

    try {
      const raw = localStorage.getItem(SOLO_SESSIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedSoloSessionEntry[];
        if (Array.isArray(parsed)) {
          setSavedSessions(parsed.slice(0, 5));
        }
      }
    } catch {
      // ignore storage errors
    }

    void refreshDatabaseReadiness(false);

    const handlePageShow = () => {
      submittingRef.current = false;
      setIsSubmitting(false);
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      if (wakeRetryTimerRef.current) {
        clearTimeout(wakeRetryTimerRef.current);
        wakeRetryTimerRef.current = null;
      }
    };
  }, [refreshDatabaseReadiness]);

  const handleOpenSetsPreview = async () => {
    playSound('button-click');
    setShowSetsModal(true);
    if (setsOverview.length > 0 || isLoadingSets) return;
    setIsLoadingSets(true);
    setSetsError(null);
    try {
      const data = await fetchSetsOverviewApi();
      setSetsOverview(data.sets);
      setPlayersBySet(data.playersBySet ?? {});
      setSetOOverview(data.setO);
    } catch (err) {
      setSetsError(
        err instanceof Error
          ? err.message
          : 'Unable to load player sets from the server.'
      );
    } finally {
      setIsLoadingSets(false);
    }
  };

  const selectedFranchise = getFranchiseById(selectedFranchiseId);
  const isDatabaseBlocked = dbReadiness.checked && !dbReadiness.ok;
  const activeBannerMessage = isDatabaseBlocked
    ? dbReadiness.message
    : errorMessage;
  const canStart =
    playerName.trim().length >= 2 &&
    Boolean(selectedFranchise) &&
    rulesAcknowledged &&
    !isDatabaseBlocked &&
    !dbReadiness.checking &&
    !isSubmitting;

  const handleRetryAction = async () => {
    const wasBlocked = isDatabaseBlocked;
    const isNowReady = await refreshDatabaseReadiness(true);
    if (!isNowReady) {
      playSound('error');
      return;
    }
    if (!wasBlocked && canStart) {
      await startSinglePlayerSession();
    } else {
      playSound('selection');
    }
  };

  const startSinglePlayerSession = async () => {
    if (submittingRef.current || isSubmitting) {
      return;
    }

    if (playerName.trim().length < 2) {
      playSound('error');
      setErrorMessage('Manager name must be at least 2 characters.');
      return;
    }

    if (!selectedFranchise) {
      playSound('error');
      setErrorMessage('Please select a valid IPL franchise.');
      return;
    }

    if (!rulesAcknowledged) {
      playSound('error');
      setErrorMessage(
        'Please tick the auction rules acknowledgement before starting.'
      );
      return;
    }

    unlockAudio();
    submittingRef.current = true;
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const res = await createSinglePlayerSessionApi({
        playerName: playerName.trim(),
        franchiseId: selectedFranchiseId,
        aiOpponentCount,
        difficulty,
        rulesAcknowledged: true,
        requirePoolIntro: true,
      });

      if (!res?.room?.code || !res?.session?.id || !res?.auction) {
        throw new Error(
          'Session was created with an incomplete server response. Please try again.'
        );
      }

      try {
        const nextEntry: SavedSoloSessionEntry = {
          code: res.room.code,
          franchiseId: selectedFranchiseId,
          aiOpponentCount,
          difficulty,
          createdAt: res.session.createdAt,
        };
        const updated = [
          nextEntry,
          ...savedSessions.filter((s) => s.code !== res.room.code),
        ].slice(0, 5);
        localStorage.setItem(SOLO_SESSIONS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }

      playSound('button-click');
      router.push(`/single-player/${res.room.code}`);
    } catch (err) {
      submittingRef.current = false;
      playSound('error');
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to start single-player auction session.';
      const errCode = (err as { code?: string; dbStatus?: string } | null)?.code;
      const errDbStatus = (err as { dbStatus?: string } | null)?.dbStatus;
      if (
        errCode === 'DB_NOT_CONFIGURED' ||
        errCode === 'DB_CONNECTION_FAILED' ||
        errCode === 'DB_SCHEMA_OUTDATED' ||
        errCode === 'EMPTY_PLAYER_POOL' ||
        errDbStatus === 'DB_COMPUTE_WAKING' ||
        errDbStatus === 'DB_QUOTA_EXCEEDED' ||
        errDbStatus === 'DATABASE_URL_INVALID'
      ) {
        setDbReadiness({
          checked: true,
          checking: false,
          waking: errDbStatus === 'DB_COMPUTE_WAKING',
          ok: false,
          dbStatus: errDbStatus ?? errCode ?? null,
          diagnosticCategory: errCode ?? null,
          message: msg,
        });
      }
      setErrorMessage(msg);
      setIsSubmitting(false);
    }
  };

  const handleStartAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    await startSinglePlayerSession();
  };

  return (
    <div className="relative min-h-[100dvh] flex flex-col justify-between bg-[#0B172B] text-white select-none overflow-x-hidden">
      <StadiumIllustration showCrowd={true} showPitch={true} />

      {/* Compact Top Header */}
      <header className="relative z-20 pt-[max(0.5rem,env(safe-area-inset-top))] px-3.5 sm:px-6 pb-2.5 flex items-center justify-between gap-2 border-b border-white/10 bg-[#071B35]/90 backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/"
            onClick={() => playSound('button-click')}
            className="w-9 h-9 sm:w-auto sm:px-3 rounded-xl bg-[#10223E] border border-white/20 hover:border-[#35C5E8] flex items-center justify-center gap-1.5 text-xs font-game font-bold text-white/90 shrink-0"
            aria-label="Back to Home"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">HOME</span>
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-[#FF8138] shrink-0" />
              <span className="font-display text-xl sm:text-2xl uppercase tracking-wide leading-none truncate">
                SOLO AUCTION SETUP
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenSetsPreview}
            className="px-2.5 sm:px-3 h-9 rounded-xl bg-[#10223E] border border-[#35C5E8]/40 text-[#35C5E8] text-xs font-game font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">SETS</span>
          </button>
          <div className="sm:hidden">
            <AudioControlPill compact hideSettingsButton />
          </div>
          <div className="hidden sm:block">
            <AudioControlPill compact />
          </div>
          <Link
            href="/rooms"
            onClick={() => playSound('button-click')}
            className="hidden md:flex arcade-btn arcade-btn-dark px-3 py-1.5 text-xs items-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5 text-[#B8F34A]" />
            <span>FRIENDS MODE</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 w-full space-y-4">
        {/* Selected Franchise & Match Summary Hero */}
        {selectedFranchise && (
          <section
            aria-label="Selected Setup Summary"
            className="rounded-2xl p-3.5 sm:p-5 bg-[#071B35]/95 border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xl transition-colors"
            style={{
              borderColor: selectedFranchise.primaryColor,
              boxShadow: `0 10px 30px ${selectedFranchise.primaryColor}25`,
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <FranchiseBadge
                shortName={selectedFranchise.shortName}
                primaryColor={selectedFranchise.primaryColor}
                secondaryColor={selectedFranchise.secondaryColor}
                textColor={selectedFranchise.textColor}
                size="md"
                isActive={true}
              />
              <div className="min-w-0">
                <span className="text-[10px] font-game font-black uppercase tracking-widest text-[#B8F34A] block">
                  YOUR SELECTED FRANCHISE
                </span>
                <h1 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide leading-none truncate">
                  {selectedFranchise.name}
                </h1>
                <p className="text-[11px] font-game text-white/70 truncate mt-0.5">
                  {selectedFranchise.motto}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/10 text-xs font-game">
              <div className="px-2.5 py-1.5 rounded-xl bg-[#101C32] border border-white/12 text-center">
                <span className="text-[9px] text-white/50 uppercase block">
                  PURSE
                </span>
                <span className="font-numbers font-black text-[#B8F34A]">
                  {formatCrores(INITIAL_PURSE_CRORES)}
                </span>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-[#101C32] border border-white/12 text-center">
                <span className="text-[9px] text-white/50 uppercase block">
                  RIVALS
                </span>
                <span className="font-numbers font-black text-[#35C5E8]">
                  {aiOpponentCount} AI ({1 + aiOpponentCount} Teams)
                </span>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-[#101C32] border border-white/12 text-center">
                <span className="text-[9px] text-white/50 uppercase block">
                  LEVEL
                </span>
                <span className="font-game font-black text-[#FFC94A] uppercase">
                  {difficulty}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Resume Recent Sessions (Compact Horizontal Strip) */}
        {savedSessions.length > 0 && (
          <section
            aria-label="Recent Single-Player Sessions"
            className="rounded-2xl p-3 border border-[#35C5E8]/30 bg-[#071B35]/90"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#35C5E8]" />
                <span className="font-game font-black text-[11px] uppercase tracking-wider text-[#35C5E8]">
                  RESUME SOLO SESSION
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {savedSessions.map((entry) => {
                const f = getFranchiseById(entry.franchiseId);
                return (
                  <Link
                    key={entry.code}
                    href={`/single-player/${entry.code}`}
                    onClick={() => playSound('button-click')}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#101C32] border border-white/15 hover:border-[#35C5E8] shrink-0 transition-colors"
                  >
                    {f && (
                      <FranchiseBadge
                        shortName={f.shortName}
                        primaryColor={f.primaryColor}
                        secondaryColor={f.secondaryColor}
                        textColor={f.textColor}
                        size="xs"
                      />
                    )}
                    <div className="text-left">
                      <span className="font-numbers font-black text-xs text-[#FFC94A] block leading-none">
                        #{entry.code}
                      </span>
                      <span className="font-game text-[10px] text-white/75 block mt-0.5">
                        {entry.aiOpponentCount} AI • {entry.difficulty.toUpperCase()}
                      </span>
                    </div>
                    <Play className="w-3.5 h-3.5 text-[#B8F34A] shrink-0" />
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {activeBannerMessage && (
          <div
            role="alert"
            data-testid="sp-error-banner"
            className={`p-3 rounded-xl border text-xs font-game font-bold flex items-center justify-between gap-3 ${
              dbReadiness.waking
                ? 'bg-[#35C5E8]/15 border-[#35C5E8]/50 text-[#9CE7FA]'
                : 'bg-[#FF5D68]/20 border-[#FF5D68]/60 text-[#FF9CA3]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {dbReadiness.waking ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin text-[#35C5E8]" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{activeBannerMessage}</span>
            </div>
            <button
              type="button"
              disabled={isSubmitting || dbReadiness.checking}
              onClick={() => {
                wakeAutoRetryRef.current = 0;
                void handleRetryAction();
              }}
              data-testid="sp-retry-btn"
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] uppercase shrink-0 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {(dbReadiness.checking || dbReadiness.waking) && (
                <Loader2 className="w-3 h-3 animate-spin" />
              )}
              <span>Retry</span>
            </button>
          </div>
        )}

        <form onSubmit={handleStartAuction} className="space-y-4">
          {/* 1. Select Franchise (Compact 2-column grid on mobile, 5-column on sm+) */}
          <section className="rounded-2xl p-3.5 sm:p-5 border border-white/15 bg-[#071B35]/90 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-game text-xs font-black uppercase text-white/85 tracking-wider">
                1. CHOOSE FRANCHISE
              </span>
              <span className="text-[11px] font-game text-[#B8F34A] font-bold flex items-center gap-1">
                <Wallet className="w-3 h-3" />
                {formatCrores(INITIAL_PURSE_CRORES)} Purse
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {FRANCHISE_CATALOG.map((f) => {
                const isSelected = f.id === selectedFranchiseId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    data-testid={`sp-franchise-${f.id}`}
                    onClick={() => {
                      playSound('selection');
                      setSelectedFranchiseId(f.id);
                    }}
                    className={`relative p-2.5 sm:p-3 rounded-xl border-2 flex sm:flex-col items-center gap-2.5 sm:gap-1.5 text-left sm:text-center cursor-pointer transition-all min-h-[58px] sm:min-h-[92px] ${
                      isSelected
                        ? 'bg-white/10'
                        : 'bg-[#101C32] border-white/12 hover:border-white/35'
                    }`}
                    style={
                      isSelected
                        ? {
                            borderColor: f.primaryColor,
                            boxShadow: `0 0 18px ${f.primaryColor}45`,
                          }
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
                    <div className="min-w-0 flex-1 sm:flex-none">
                      <span className="font-game font-black text-xs text-white block leading-tight">
                        {f.shortName}
                      </span>
                      <span className="text-[10px] text-white/65 truncate block max-w-[115px]">
                        {f.city}
                      </span>
                    </div>
                    {isSelected && (
                      <span className="w-5 h-5 sm:w-4 sm:h-4 rounded-full bg-[#B8F34A] text-[#071B35] flex items-center justify-center shrink-0 sm:absolute sm:top-1.5 sm:right-1.5">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Opponents, Difficulty & Manager Name */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Computer Opponents */}
            <section className="rounded-2xl p-3.5 sm:p-5 border border-white/15 bg-[#071B35]/90 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-game text-xs font-black uppercase text-white/85 tracking-wider">
                  2. COMPUTER OPPONENTS
                </span>
                <span className="text-[11px] font-numbers font-bold text-[#35C5E8]">
                  {1 + aiOpponentCount} Teams Total
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {ALLOWED_AI_OPPONENT_COUNTS.map((count) => {
                  const active = aiOpponentCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      data-testid={`sp-ai-count-${count}`}
                      onClick={() => {
                        playSound('selection');
                        setAiOpponentCount(count);
                      }}
                      className={`py-2.5 px-2 rounded-xl border-2 text-center cursor-pointer transition-all min-h-[60px] flex flex-col items-center justify-center ${
                        active
                          ? 'bg-[#35C5E8]/18 border-[#35C5E8] text-white shadow-[0_0_12px_rgba(53,197,232,0.25)]'
                          : 'bg-[#101C32] border-white/15 text-white/75 hover:border-white/35'
                      }`}
                    >
                      <span className="font-numbers font-black text-xl leading-none text-[#35C5E8]">
                        {count}
                      </span>
                      <span className="font-game font-bold text-[10px] uppercase mt-1">
                        {count === 1 ? 'AI' : 'AIs'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Difficulty + Manager Name */}
            <section className="rounded-2xl p-3.5 sm:p-5 border border-white/15 bg-[#071B35]/90 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-game text-xs font-black uppercase text-white/85 tracking-wider">
                  3. AI DIFFICULTY
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    setShowPersonalitiesModal(true);
                  }}
                  className="text-[11px] font-game font-bold text-[#35C5E8] hover:underline cursor-pointer"
                >
                  AI Profiles →
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTY_OPTIONS.map((opt) => {
                  const active = difficulty === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`sp-difficulty-${opt.id}`}
                      onClick={() => {
                        playSound('selection');
                        setDifficulty(opt.id);
                      }}
                      className={`p-2.5 rounded-xl border-2 text-center cursor-pointer transition-all min-h-[58px] flex flex-col justify-center ${
                        active
                          ? 'bg-white/10 text-white'
                          : 'bg-[#101C32] border-white/15 text-white/75 hover:border-white/35'
                      }`}
                      style={active ? { borderColor: opt.accent } : undefined}
                    >
                      <span
                        className="font-game font-black text-xs uppercase block"
                        style={{ color: opt.accent }}
                      >
                        {opt.label}
                      </span>
                      <span className="text-[10px] text-white/65 leading-tight block mt-0.5">
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="sp-player-name"
                  className="block font-game text-[10px] font-black uppercase text-white/70 mb-1 tracking-wider"
                >
                  MANAGER NAME
                </label>
                <input
                  id="sp-player-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={30}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="e.g. Captain"
                  className="w-full bg-[#101C32] border-2 border-white/15 rounded-xl px-3.5 py-2 font-game font-bold text-white text-sm focus:border-[#B8F34A] outline-none"
                />
              </div>
            </section>
          </div>

          {/* Sticky Bottom Action Bar (Accessible on Mobile Portrait & Desktop) */}
          <section className="sticky bottom-0 z-30 -mx-3.5 sm:mx-0 px-3.5 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#061428]/95 backdrop-blur-md border-t-2 sm:border-2 sm:rounded-2xl border-[#B8F34A]/40 shadow-[0_-10px_30px_rgba(0,0,0,0.75)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2.5 cursor-pointer select-none flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={rulesAcknowledged}
                  onChange={(e) => {
                    playSound('button-click');
                    setRulesAcknowledged(e.target.checked);
                  }}
                  data-testid="sp-rules-checkbox"
                  className="w-5 h-5 accent-[#B8F34A] rounded cursor-pointer shrink-0"
                />
                <span className="font-game font-bold text-xs text-white/90 leading-snug">
                  I accept the auction rules (₹100 Cr, +₹10L / +₹25L)
                </span>
              </label>

              <button
                type="button"
                onClick={() => {
                  playSound('modal-open');
                  setShowRulesSheet(true);
                }}
                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#101C32] border border-[#FFC94A]/40 text-[11px] font-game font-bold text-[#FFC94A] flex items-center gap-1 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Rules</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={!canStart}
              data-testid="sp-start-auction-btn"
              className={`arcade-btn w-full min-h-[52px] py-3.5 px-6 text-base font-black uppercase tracking-wider flex items-center justify-center gap-2.5 ${
                canStart
                  ? 'arcade-btn-green cursor-pointer shadow-[0_6px_0_#5E9911,0_12px_28px_rgba(184,243,74,0.35)]'
                  : 'bg-white/10 text-white/40 border-white/10 cursor-not-allowed shadow-none'
              }`}
            >
              {dbReadiness.checking || dbReadiness.waking ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin text-white/60" />
                  <span>
                    {dbReadiness.waking
                      ? 'WAKING AUCTION DATABASE...'
                      : 'CHECKING AUCTION DATABASE...'}
                  </span>
                </>
              ) : isDatabaseBlocked ? (
                <>
                  <AlertCircle className="w-5 h-5 text-[#FF9CA3]" />
                  <span>DATABASE UNAVAILABLE — RETRY ABOVE</span>
                </>
              ) : isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin text-[#071B35]" />
                  <span>ENTERING READY ROOM...</span>
                </>
              ) : (
                <>
                  <Gavel className="w-5 h-5 text-[#071B35]" />
                  <span>
                    ENTER READY ROOM ({selectedFranchise?.shortName ?? 'TEAM'} vs{' '}
                    {aiOpponentCount} AI)
                  </span>
                  <ArrowRight className="w-5 h-5 text-[#071B35]" />
                </>
              )}
            </button>
          </section>
        </form>
      </main>

      {/* Official Rules Bottom Sheet */}
      <BottomSheet
        isOpen={showRulesSheet}
        onClose={() => setShowRulesSheet(false)}
        title="OFFICIAL AUCTION RULES"
        subtitle="Sets A–P & Set O • +₹10L / +₹25L Increments"
        accentColor="#FFC94A"
        maxWidthClass="sm:max-w-2xl"
      >
        <div className="space-y-3">
          {PRE_AUCTION_RULES.map((rule) => (
            <div
              key={rule.number}
              className="bg-[#0B1E38] border border-white/12 rounded-xl p-3.5"
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded bg-[#FFC94A]/15 border border-[#FFC94A]/40 font-game font-black text-[10px] text-[#FFC94A]">
                  RULE {rule.number}
                </span>
                <h3 className="font-game font-black text-xs text-white uppercase">
                  {rule.title}
                </h3>
              </div>
              <p className="text-xs font-game font-bold text-[#35C5E8] mb-1">
                {rule.summary}
              </p>
              <ul className="space-y-0.5 text-[11px] text-white/75">
                {rule.details.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* AI Franchise Personalities Preview Sheet */}
      <BottomSheet
        isOpen={showPersonalitiesModal}
        onClose={() => setShowPersonalitiesModal(false)}
        title="AI STRATEGY PROFILES"
        subtitle="Fictional AI tendencies • Equal ₹100 Cr starting purse"
        accentColor="#35C5E8"
        maxWidthClass="sm:max-w-3xl"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {FRANCHISE_CATALOG.map((f) => {
            const profile = getPublicFranchisePersonality(f.id);
            const isUserTeam = f.id === selectedFranchiseId;
            return (
              <div
                key={f.id}
                className="rounded-2xl p-3.5 bg-[#0B1E38] border-2 space-y-2"
                style={{ borderColor: `${f.primaryColor}70` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FranchiseBadge
                      shortName={f.shortName}
                      primaryColor={f.primaryColor}
                      secondaryColor={f.secondaryColor}
                      textColor={f.textColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-game font-black text-xs text-white truncate">
                          {f.name}
                        </span>
                        {isUserTeam && (
                          <span className="text-[8px] font-game font-black uppercase px-1.5 py-0.2 rounded bg-[#B8F34A] text-[#071B35]">
                            YOU
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-game font-bold text-[#FFC94A] block">
                        {profile.personalityName}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-white/70 leading-snug">
                  {profile.shortDescription}
                </p>
                <div className="flex flex-wrap gap-1">
                  {profile.strategicTendencies.map((t) => (
                    <span
                      key={t}
                      className="text-[9px] font-game font-bold px-1.5 py-0.5 rounded bg-[#071B35] border border-white/15 text-[#35C5E8]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </BottomSheet>

      {/* Optional Set Overview Preview Modal */}
      {showSetsModal && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Single-Player Set Overview Preview"
        >
          <div
            className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md"
            onClick={() => setShowSetsModal(false)}
          />
          <div className="relative z-10 w-full max-w-6xl game-card-elevated border-2 border-[#35C5E8]/55 overflow-hidden max-h-[92dvh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 bg-[#071B35] border-b border-white/15">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#35C5E8]" />
                <span className="font-game font-black text-xs uppercase text-white">
                  PLAYER SETS PREVIEW (A → P &amp; SET O)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSetsModal(false)}
                className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 sm:p-4 overflow-y-auto">
              {isLoadingSets ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm font-game text-white/70">
                  <Loader2 className="w-5 h-5 animate-spin text-[#35C5E8]" />
                  <span>Loading player sets...</span>
                </div>
              ) : setsError ? (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-[#FF5D68]/20 border border-[#FF5D68]/60 text-[#FF9CA3] text-xs font-game font-bold flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{setsError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSetsError(null);
                      void handleOpenSetsPreview();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] uppercase shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <SetOverviewBrowser
                  sets={setsOverview}
                  playersBySet={playersBySet}
                  setO={setOOverview}
                  franchises={[]}
                  mode="demo"
                  isHost={false}
                  enterDisabledReason="Start the single-player auction first to enter sets."
                  onEnterSet={() => setShowSetsModal(false)}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
