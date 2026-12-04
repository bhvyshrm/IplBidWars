'use client';

import React, { useState, useEffect, useRef } from 'react';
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
import { GameLogo } from '@/components/game/GameLogo';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { AudioControlPill } from '@/components/audio/AudioControlPill';
import { SetOverviewBrowser } from '@/components/sets/SetOverviewBrowser';
import { FRANCHISE_CATALOG, getFranchiseById } from '@/lib/franchises';
import {
  DIFFICULTY_MODE_DETAILS,
  getPublicFranchisePersonality,
} from '@/lib/ai/franchise-personalities';
import { INITIAL_PURSE_CRORES, PRE_AUCTION_RULES } from '@/lib/auction-rules';
import { createSinglePlayerSessionApi } from '@/lib/api/single-player-client';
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
    desc: DIFFICULTY_MODE_DETAILS.easy.shortDesc,
    accent: DIFFICULTY_MODE_DETAILS.easy.accent,
  },
  {
    id: 'medium',
    label: DIFFICULTY_MODE_DETAILS.medium.label,
    desc: DIFFICULTY_MODE_DETAILS.medium.shortDesc,
    accent: DIFFICULTY_MODE_DETAILS.medium.accent,
  },
  {
    id: 'hard',
    label: DIFFICULTY_MODE_DETAILS.hard.label,
    desc: DIFFICULTY_MODE_DETAILS.hard.shortDesc,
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
  const [setsError, setSetsError] = useState<string | null>(null);
  const [savedSessions, setSavedSessions] = useState<SavedSoloSessionEntry[]>(
    []
  );

  // Optional Set Overview preview modal
  const [showSetsModal, setShowSetsModal] = useState(false);
  const [showPersonalitiesModal, setShowPersonalitiesModal] = useState(false);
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

  useEffect(() => {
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

    const handlePageShow = () => {
      submittingRef.current = false;
      setIsSubmitting(false);
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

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
  const canStart =
    playerName.trim().length >= 2 &&
    Boolean(selectedFranchise) &&
    rulesAcknowledged &&
    !isSubmitting;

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
        'Please review and acknowledge the auction rules before starting.'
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

      playSound('auction-start');
      router.push(`/single-player/${res.room.code}`);
    } catch (err) {
      submittingRef.current = false;
      playSound('error');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to start single-player auction session.'
      );
      setIsSubmitting(false);
    }
  };

  const handleStartAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    await startSinglePlayerSession();
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#0B172B] text-white select-none">
      <StadiumIllustration showCrowd={true} showPitch={true} />

      {/* Top Bar */}
      <header className="relative z-20 px-4 sm:px-8 py-3 flex items-center justify-between border-b border-white/10 bg-[#071B35]/80 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            onClick={() => playSound('button-click')}
            className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>MAIN MENU</span>
          </Link>
          <GameLogo size="sm" showTagline={false} />
        </div>

        <div className="flex items-center gap-2">
          <AudioControlPill compact />
          <Link
            href="/rooms"
            onClick={() => playSound('button-click')}
            className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs hidden sm:flex items-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5 text-[#B8F34A]" />
            <span>PLAY WITH FRIENDS</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 w-full space-y-6">
        {/* Title Banner */}
        <div className="game-card-elevated p-5 sm:p-7 border-2 border-[#FF8138]/55 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Bot className="w-4 h-4 text-[#FF8138]" />
              <span className="font-game text-xs font-black tracking-widest text-[#FF8138] uppercase">
                SINGLE-PLAYER MODE • PLAY AGAINST COMPUTER
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl text-white uppercase tracking-wide leading-none">
              SOLO AUCTION CONFIGURATION
            </h1>
            <p className="text-xs sm:text-sm text-white/75 mt-1.5 max-w-2xl">
              Choose your IPL franchise, pick the number of computer-controlled
              rivals, configure AI difficulty, and launch a persistent solo
              auction session with ₹100 Cr purses.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenSetsPreview}
            className="arcade-btn arcade-btn-dark px-4 py-2.5 text-xs uppercase border-[#35C5E8]/50 text-[#35C5E8] flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            <span>PREVIEW PLAYER SETS (A–P)</span>
          </button>
        </div>

        {/* Resume Recent Single-Player Sessions */}
        {savedSessions.length > 0 && (
          <section
            aria-label="Recent Single-Player Sessions"
            className="game-card p-4 border border-[#35C5E8]/35 bg-[#071B35]/90"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#35C5E8]" />
                <h2 className="font-game font-black text-xs uppercase tracking-wider text-[#35C5E8]">
                  RECENT SOLO SESSIONS (RESUME WHERE YOU LEFT OFF)
                </h2>
              </div>
              <span className="text-[10px] font-game text-white/50">
                Each new game starts a fresh isolated session
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {savedSessions.map((entry) => {
                const f = getFranchiseById(entry.franchiseId);
                return (
                  <Link
                    key={entry.code}
                    href={`/single-player/${entry.code}`}
                    onClick={() => playSound('button-click')}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#101C32] border border-white/15 hover:border-[#35C5E8] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {f && (
                        <FranchiseBadge
                          shortName={f.shortName}
                          primaryColor={f.primaryColor}
                          secondaryColor={f.secondaryColor}
                          textColor={f.textColor}
                          size="xs"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="font-numbers font-black text-xs text-[#FFC94A] block">
                          #{entry.code}
                        </span>
                        <span className="font-game text-[11px] text-white/80 truncate block">
                          {f?.shortName ?? entry.franchiseId.toUpperCase()} vs{' '}
                          {entry.aiOpponentCount} AI •{' '}
                          {entry.difficulty.toUpperCase()}
                        </span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-game font-black text-[#B8F34A] shrink-0">
                      <Play className="w-3 h-3" />
                      RESUME
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-[#FF5D68]/20 border border-[#FF5D68]/60 text-[#FF9CA3] text-xs font-game font-bold flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void startSinglePlayerSession()}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] uppercase shrink-0 cursor-pointer disabled:opacity-50"
            >
              Retry
            </button>
          </div>
        )}

        <form onSubmit={handleStartAuction} className="space-y-6">
          {/* Step 1: Manager Identity + Franchise Selection */}
          <section className="game-card p-5 border border-white/15 bg-[#071B35]/90 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="sp-player-name"
                  className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5 tracking-wider"
                >
                  YOUR MANAGER NAME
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
                  className="w-full bg-[#101C32] border-2 border-white/20 rounded-xl px-4 py-2.5 font-game font-bold text-white text-sm focus:border-[#B8F34A] outline-none"
                />
              </div>

              <div className="bg-[#101C32] border border-white/15 rounded-xl px-4 py-2.5 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-game uppercase text-white/55 flex items-center gap-1">
                    <Wallet className="w-3 h-3 text-[#B8F34A]" />
                    STARTING PURSE (EVERY TEAM)
                  </span>
                  <span className="font-numbers font-black text-xl text-[#B8F34A]">
                    {formatCrores(INITIAL_PURSE_CRORES)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-game uppercase text-white/55 block">
                    TOTAL TEAMS
                  </span>
                  <span className="font-numbers font-black text-base text-[#35C5E8]">
                    {1 + aiOpponentCount} ({1} You + {aiOpponentCount} AI)
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-game text-[11px] font-black uppercase text-white/80 tracking-wider">
                  1. SELECT YOUR IPL FRANCHISE
                </span>
                {selectedFranchise && (
                  <span
                    className="font-game text-xs font-black px-2.5 py-0.5 rounded-lg"
                    style={{
                      backgroundColor: selectedFranchise.primaryColor,
                      color: selectedFranchise.textColor,
                    }}
                  >
                    {selectedFranchise.name} ({selectedFranchise.shortName})
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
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
                      className={`relative p-3 rounded-2xl border-2 flex flex-col items-center text-center cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-white/10 scale-[1.02]'
                          : 'bg-[#101C32] border-white/15 hover:border-white/35'
                      }`}
                      style={
                        isSelected
                          ? {
                              borderColor: f.primaryColor,
                              boxShadow: `0 0 20px ${f.primaryColor}45`,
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
                      <span className="font-game font-black text-xs text-white mt-2">
                        {f.shortName}
                      </span>
                      <span className="text-[10px] text-white/65 truncate max-w-full">
                        {f.name}
                      </span>
                      <span className="font-numbers text-[10px] text-[#B8F34A] font-bold mt-0.5">
                        {formatCrores(INITIAL_PURSE_CRORES)}
                      </span>
                      {isSelected && (
                        <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-[#B8F34A] text-[#071B35] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Step 2 & 3: AI Opponent Count & Difficulty */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="game-card p-5 border border-white/15 bg-[#071B35]/90 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-game text-[11px] font-black uppercase text-white/80 tracking-wider">
                  2. NUMBER OF AI OPPONENTS
                </span>
                <span className="text-[11px] font-game text-[#35C5E8] font-bold">
                  Unique Franchises Auto-Assigned
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                      className={`p-3 rounded-xl border-2 text-center cursor-pointer transition-all ${
                        active
                          ? 'bg-[#35C5E8]/15 border-[#35C5E8] text-white'
                          : 'bg-[#101C32] border-white/15 text-white/75 hover:border-white/35'
                      }`}
                    >
                      <span className="font-numbers font-black text-2xl block leading-none text-[#35C5E8]">
                        {count}
                      </span>
                      <span className="font-game font-bold text-[11px] uppercase block mt-1">
                        {count === 1 ? '1 AI Rival' : `${count} AI Rivals`}
                      </span>
                      <span className="text-[10px] text-white/55 block">
                        {1 + count} Teams Total
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-white/65">
                Your selected franchise (
                <strong className="text-white">
                  {selectedFranchise?.shortName ?? selectedFranchiseId.toUpperCase()}
                </strong>
                ) is reserved exclusively for you. {aiOpponentCount} other
                unique IPL franchises will be assigned to AI participants, each
                initialized with ₹100 Cr.
              </p>
            </section>

            <section className="game-card p-5 border border-white/15 bg-[#071B35]/90 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-game text-[11px] font-black uppercase text-white/80 tracking-wider">
                  3. AI DIFFICULTY SETTING
                </span>
                <span className="text-[11px] font-game text-[#FFC94A] font-bold">
                  Persisted in Session
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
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
                      className={`p-3 rounded-xl border-2 text-left cursor-pointer transition-all ${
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
                      <span className="text-[10px] text-white/65 leading-snug block mt-1">
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-white/55">
                  Difficulty governs AI evaluation precision, planning horizon, scarcity tracking, and reserve accuracy under identical rules.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    setShowPersonalitiesModal(true);
                  }}
                  className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#35C5E8]/15 border border-[#35C5E8]/40 text-[10px] font-game font-black uppercase text-[#35C5E8] hover:bg-[#35C5E8]/25 cursor-pointer"
                >
                  Inspect AI Personalities
                </button>
              </div>
            </section>
          </div>

          {/* Step 4: Review Official Auction Rules */}
          <section className="game-card p-5 border border-white/15 bg-[#071B35]/90 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#FFC94A]" />
                <h2 className="font-game font-black text-xs sm:text-sm uppercase tracking-wider text-[#FFC94A]">
                  4. REVIEW AUCTION RULES
                </h2>
              </div>
              <span className="text-[11px] font-game text-white/60">
                Same authoritative rules as multiplayer (Sets A–P, Set O, +₹10 L / +₹25 L increments)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {PRE_AUCTION_RULES.map((rule) => (
                <div
                  key={rule.number}
                  className="bg-[#101C32]/90 border border-white/12 rounded-xl p-3.5"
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
                  <ul className="space-y-0.5 text-[11px] text-white/70">
                    {rule.details.map((d, i) => (
                      <li key={i}>• {d}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <label className="flex items-center gap-3 cursor-pointer select-none p-3 rounded-xl bg-[#101C32] border border-white/15 flex-1">
                <input
                  type="checkbox"
                  checked={rulesAcknowledged}
                  onChange={(e) => {
                    playSound('button-click');
                    setRulesAcknowledged(e.target.checked);
                  }}
                  data-testid="sp-rules-checkbox"
                  className="w-5 h-5 accent-[#B8F34A] rounded cursor-pointer"
                />
                <span className="font-game font-bold text-xs sm:text-sm text-white">
                  I have reviewed and understood the official IPL Bid Wars
                  auction rules.
                </span>
              </label>

              <button
                type="submit"
                disabled={!canStart}
                data-testid="sp-start-auction-btn"
                className={`arcade-btn py-3.5 px-7 text-sm sm:text-base font-black uppercase tracking-wider flex items-center justify-center gap-2.5 ${
                  canStart
                    ? 'arcade-btn-green cursor-pointer shadow-[0_6px_0_#5E9911,0_12px_28px_rgba(184,243,74,0.4)]'
                    : 'bg-white/10 text-white/40 border-white/10 cursor-not-allowed shadow-none'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin text-[#071B35]" />
                    <span>INITIALIZING SESSION...</span>
                  </>
                ) : (
                  <>
                    <Gavel className="w-5 h-5 text-[#071B35]" />
                    <span>START NEW AUCTION</span>
                    <ArrowRight className="w-5 h-5 text-[#071B35]" />
                  </>
                )}
              </button>
            </div>

            {!rulesAcknowledged && !errorMessage && (
              <p className="text-[11px] font-game text-[#FFC94A]/90">
                Tick the rules acknowledgement checkbox above to enable Start New Auction.
              </p>
            )}

            {errorMessage && (
              <div
                role="alert"
                data-testid="sp-bottom-error"
                className="p-3.5 rounded-xl bg-[#FF5D68]/20 border border-[#FF5D68]/60 text-[#FF9CA3] text-xs font-game font-bold flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  disabled={isSubmitting || !rulesAcknowledged}
                  onClick={() => void startSinglePlayerSession()}
                  data-testid="sp-retry-btn"
                  className="px-3.5 py-1.5 rounded-lg bg-[#FF5D68]/30 hover:bg-[#FF5D68]/45 border border-[#FF5D68]/60 text-white text-[11px] uppercase shrink-0 cursor-pointer disabled:opacity-50"
                >
                  Retry Start
                </button>
              </div>
            )}
          </section>
        </form>
      </main>

      {/* Optional AI Franchise Personalities Preview Modal */}
      {showPersonalitiesModal && (
        <div
          className="fixed inset-0 z-[56] flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Fictional AI Franchise Personalities"
        >
          <div
            className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md"
            onClick={() => setShowPersonalitiesModal(false)}
          />
          <div className="relative z-10 w-full max-w-4xl game-card-elevated border-2 border-[#35C5E8]/55 overflow-hidden max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 bg-[#071B35] border-b border-white/15">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#35C5E8]" />
                <div>
                  <span className="font-game font-black text-xs uppercase text-white block">
                    AI FRANCHISE STRATEGY PROFILES
                  </span>
                  <span className="text-[10px] font-game text-white/55">
                    Fictional game-strategy tendencies • Equal rules &amp; ₹100 Cr starting purse
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPersonalitiesModal(false)}
                className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3">
              {FRANCHISE_CATALOG.map((f) => {
                const profile = getPublicFranchisePersonality(f.id);
                const isUserTeam = f.id === selectedFranchiseId;
                return (
                  <div
                    key={f.id}
                    className="rounded-2xl p-3.5 bg-[#101C32]/90 border-2 space-y-2"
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
                                YOUR TEAM
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-game font-bold text-[#FFC94A] block">
                            {profile.personalityName}
                          </span>
                        </div>
                      </div>
                      <span className="text-[9px] font-game uppercase px-1.5 py-0.5 rounded bg-white/10 text-white/70 shrink-0">
                        {profile.responseStyle} tempo
                      </span>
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
                      {profile.typicalPriorities.map((p) => (
                        <span
                          key={p}
                          className="text-[9px] font-game px-1.5 py-0.5 rounded bg-[#071B35] border border-white/10 text-white/65"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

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
          <div className="relative z-10 w-full max-w-6xl game-card-elevated border-2 border-[#35C5E8]/55 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 bg-[#071B35] border-b border-white/15">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#35C5E8]" />
                <span className="font-game font-black text-xs uppercase text-white">
                  MASTER PLAYER CATALOG &amp; SETS PREVIEW (A → P &amp; SET O)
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
            <div className="p-4 overflow-y-auto">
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
