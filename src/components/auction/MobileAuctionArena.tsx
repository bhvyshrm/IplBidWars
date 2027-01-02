'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  Brain,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Gavel,
  Globe,
  HelpCircle,
  Info,
  Layers,
  Loader2,
  MessageSquarePlus,
  MoreVertical,
  Pause,
  Play,
  SkipForward,
  Sliders,
  Smartphone,
  Swords,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { Player } from '@/lib/types';
import type {
  AuctionFranchiseState,
  AuctionStateSnapshot,
} from '@/lib/realtime/auction-types';
import type { SocketConnectionStatus } from '@/lib/realtime/use-room-socket';
import { getNextBidIncrement, isMarqueeSetCode } from '@/lib/auction-rules';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';
import { AudioControlPill } from '@/components/audio/AudioControlPill';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { GameFranchiseBar } from '@/components/auction/GameFranchiseBar';
import { GameActivitySidebar } from '@/components/auction/GameActivitySidebar';
import { SoloAiInsightPanel } from '@/components/auction/SoloAiInsightPanel';
import { BottomSheet } from '@/components/ui/BottomSheet';

interface MobileAuctionArenaProps {
  roomCode: string;
  roomName: string;
  isDemo: boolean;
  isSinglePlayer: boolean;
  isHost: boolean;
  connectionStatus: SocketConnectionStatus;
  isHttpSyncActive?: boolean;
  aiDifficulty?: string | null;
  aiOpponentCount: number;
  onlineCount: number;
  totalParticipants: number;
  auction: AuctionStateSnapshot;
  activePlayer: Player;
  catalogPlayers: Player[];
  activeSetCode: string;
  activeSetProgress: {
    processedOrActiveInSet: number;
    totalInSet: number;
    remainingInSet: number;
  };
  userFranchise?: AuctionFranchiseState;
  leadingFranchise?: AuctionFranchiseState;
  aiPendingFranchise?: AuctionFranchiseState;
  hasPassed: boolean;
  isSubmitting: boolean;
  isPendingBid?: boolean;
  copiedCode: boolean;
  feedbackBanner: { type: 'success' | 'error' | 'info'; message: string } | null;
  onPlaceBid: () => void;
  onPass: () => void;
  onTogglePause: () => void;
  onSinglePlayerDropHammer?: () => void;
  onNextPlayer?: () => void;
  onReAuction?: () => void;
  onSimulateRivalBid?: () => void;
  onDemoDropHammer?: () => void;
  onDemoNextPlayer?: () => void;
  onInspectPlayer: (player: Player) => void;
  onInspectFranchise: (franchiseId: string) => void;
  onOpenSets: (setCode?: string | null) => void;
  onOpenComparison: () => void;
  onOpenParticipants: () => void;
  onOpenGuide: () => void;
  onOpenFeedback: () => void;
  onCopyRoomCode: () => void;
  onRequestExit: () => void;
}

export function MobileAuctionArena({
  roomCode,
  isDemo,
  isSinglePlayer,
  isHost,
  connectionStatus,
  isHttpSyncActive = false,
  aiDifficulty,
  aiOpponentCount,
  onlineCount,
  totalParticipants,
  auction,
  activePlayer,
  catalogPlayers,
  activeSetCode,
  activeSetProgress,
  userFranchise,
  leadingFranchise,
  aiPendingFranchise,
  hasPassed,
  isSubmitting,
  isPendingBid = false,
  copiedCode,
  feedbackBanner,
  onPlaceBid,
  onPass,
  onTogglePause,
  onSinglePlayerDropHammer,
  onNextPlayer,
  onReAuction,
  onSimulateRivalBid,
  onDemoDropHammer,
  onDemoNextPlayer,
  onInspectPlayer,
  onInspectFranchise,
  onOpenSets,
  onOpenComparison,
  onOpenParticipants,
  onOpenGuide,
  onOpenFeedback,
  onCopyRoomCode,
  onRequestExit,
}: MobileAuctionArenaProps) {
  const { playSound, setIsSettingsOpen } = useAudio();
  const [showActivitySheet, setShowActivitySheet] = useState(false);
  const [showScoutSheet, setShowScoutSheet] = useState(false);
  const [showMenuSheet, setShowMenuSheet] = useState(false);
  const [landscapeFeedTab, setLandscapeFeedTab] = useState<'feed' | 'upcoming'>('feed');
  const [showRotateTip, setShowRotateTip] = useState(true);
  const [flashKey, setFlashKey] = useState(0);
  const [teamFlashKey, setTeamFlashKey] = useState(0);
  const [acceptedPulseKey, setAcceptedPulseKey] = useState(0);
  const [bidCooldownActive, setBidCooldownActive] = useState(false);
  const bidCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevBidRef = useRef<number | null>(null);
  const prevLeadingRef = useRef<string | null>(null);

  useEffect(() => {
    if (auction.currentBid !== null && auction.currentBid !== prevBidRef.current) {
      setFlashKey((k) => k + 1);
      setTeamFlashKey((k) => k + 1);
    }
    const nowLeadingId = leadingFranchise?.id ?? null;
    if (nowLeadingId && nowLeadingId !== prevLeadingRef.current) {
      setTeamFlashKey((k) => k + 1);
    }
    if (
      userFranchise &&
      nowLeadingId === userFranchise.id &&
      auction.currentBid !== null &&
      !isPendingBid &&
      (prevLeadingRef.current !== userFranchise.id || prevBidRef.current !== auction.currentBid)
    ) {
      setAcceptedPulseKey((k) => k + 1);
    }
    prevBidRef.current = auction.currentBid;
    prevLeadingRef.current = nowLeadingId;
  }, [auction.currentBid, leadingFranchise?.id, userFranchise, isPendingBid]);

  useEffect(() => {
    setBidCooldownActive(false);
    if (bidCooldownTimerRef.current) {
      clearTimeout(bidCooldownTimerRef.current);
      bidCooldownTimerRef.current = null;
    }
  }, [auction.currentBid, auction.nextValidBid, activePlayer.id]);

  useEffect(() => {
    return () => {
      if (bidCooldownTimerRef.current) {
        clearTimeout(bidCooldownTimerRef.current);
      }
    };
  }, []);

  const isConnected =
    isSinglePlayer || isHttpSyncActive || connectionStatus === 'connected';
  const isLotActive = auction.status === 'ACTIVE';
  const isLeading =
    Boolean(userFranchise) && leadingFranchise?.id === userFranchise?.id;
  const isSquadFull = userFranchise
    ? userFranchise.slotsFilled >= userFranchise.totalSlots
    : false;
  const isOverseasFull = userFranchise
    ? activePlayer.isOverseas &&
      userFranchise.overseasFilled >= userFranchise.maxOverseas
    : false;
  const canAfford = userFranchise
    ? userFranchise.purse >= auction.nextValidBid
    : false;

  let bidDisabledReason: string | null = null;
  if (!isDemo && !isSinglePlayer && !isConnected) {
    bidDisabledReason = 'Reconnecting to server...';
  } else if (!userFranchise) {
    bidDisabledReason = 'Spectator view';
  } else if (auction.status === 'PAUSED') {
    bidDisabledReason = 'Auction paused by host';
  } else if (auction.status === 'SOLD') {
    bidDisabledReason = 'Player sold — awaiting next lot';
  } else if (auction.status === 'UNSOLD') {
    bidDisabledReason = 'Player unsold — awaiting next action';
  } else if (auction.status === 'SET_COMPLETED') {
    bidDisabledReason = 'Set completed';
  } else if (auction.status === 'COMPLETED') {
    bidDisabledReason = 'Auction complete';
  } else if (hasPassed) {
    bidDisabledReason = 'You passed on this player';
  } else if (isLeading && !isPendingBid) {
    bidDisabledReason = 'You hold the highest bid';
  } else if (isSquadFull) {
    bidDisabledReason = 'Your squad is full';
  } else if (isOverseasFull) {
    bidDisabledReason = 'Overseas limit reached (max 8)';
  } else if (!canAfford) {
    bidDisabledReason = `Need ${formatCrores(auction.nextValidBid)} (Purse ${formatCrores(
      userFranchise.purse
    )})`;
  }

  const canBid =
    !bidDisabledReason &&
    !isSubmitting &&
    !isPendingBid &&
    !bidCooldownActive &&
    isLotActive;
  const canPass =
    isLotActive &&
    Boolean(userFranchise) &&
    !isLeading &&
    !hasPassed &&
    (isDemo || isSinglePlayer || isConnected) &&
    !isSubmitting;

  const handleSafePlaceBid = () => {
    if (!canBid) return;
    setBidCooldownActive(true);
    if (bidCooldownTimerRef.current) {
      clearTimeout(bidCooldownTimerRef.current);
    }
    bidCooldownTimerRef.current = setTimeout(() => {
      setBidCooldownActive(false);
    }, 160);
    onPlaceBid();
  };

  const activeIncrement =
    auction.currentBid !== null ? getNextBidIncrement(auction.currentBid) : 0;
  const isUrgent = isLotActive && auction.remainingSeconds <= 5 && auction.remainingSeconds > 3;
  const isCritical = isLotActive && auction.remainingSeconds <= 3;
  const timerPct =
    auction.timerDuration > 0
      ? Math.max(0, Math.min(100, (auction.remainingSeconds / auction.timerDuration) * 100))
      : 0;

  const statusChip =
    auction.status === 'SOLD'
      ? { label: 'SOLD', cls: 'bg-[#B8F34A] text-[#071B35]' }
      : auction.status === 'UNSOLD'
      ? { label: 'UNSOLD', cls: 'bg-[#FF5D68] text-white' }
      : auction.status === 'PAUSED'
      ? { label: 'PAUSED', cls: 'bg-[#FFC94A] text-[#071B35]' }
      : auction.hammerStage === 2
      ? { label: 'GOING TWICE!', cls: 'bg-[#FF5D68] text-white animate-pulse' }
      : auction.hammerStage === 1
      ? { label: 'GOING ONCE', cls: 'bg-[#FF8138] text-white' }
      : {
          label: 'ON THE BLOCK',
          cls: 'bg-[#B8F34A]/20 text-[#B8F34A] border border-[#B8F34A]/45',
        };

  // Upcoming players within active set
  const upcomingSetPlayers = useMemo(() => {
    const statusMap = new Map(auction.players.map((ps) => [ps.id, ps]));
    const inSet = catalogPlayers.filter((p) =>
      isMarqueeSetCode(activeSetCode)
        ? p.auctionTier === 'MARQUEE'
        : (p.setCode ?? '').toUpperCase() === activeSetCode
    );
    const activeIdx = Math.max(
      0,
      inSet.findIndex((p) => p.id === activePlayer.id)
    );
    return inSet.slice(activeIdx, activeIdx + 12).map((p) => ({
      player: p,
      lotStatus: statusMap.get(p.id)?.status ?? p.status,
      soldPrice: statusMap.get(p.id)?.soldPrice,
    }));
  }, [auction.players, catalogPlayers, activeSetCode, activePlayer.id]);

  const activeCompetitors = useMemo(() => {
    const activeIds = Array.from(
      new Set(
        auction.activity
          .filter(
            (e) => e.type === 'BID' && e.playerId === activePlayer.id && e.franchiseId
          )
          .map((e) => e.franchiseId as string)
      )
    ).filter((fid) => !auction.passedFranchiseIds.includes(fid));
    return auction.franchises.filter((f) => activeIds.includes(f.id));
  }, [auction.activity, auction.passedFranchiseIds, auction.franchises, activePlayer.id]);

  const isBiddingWar = isLotActive && activeCompetitors.length >= 2;
  const recentEvents = auction.activity.slice(0, 3);
  const latestCommentary = auction.activity[0]?.message ?? null;

  return (
    <div className="lg:hidden relative z-10 flex-1 flex flex-col min-h-0 overflow-x-hidden">
      {/* ================================================= */}
      {/* A. COMPACT MOBILE TOP HEADER                      */}
      {/* ================================================= */}
      <header className="sticky top-0 z-30 bg-[#06152A]/95 border-b border-white/12 backdrop-blur-md pt-[max(0.45rem,env(safe-area-inset-top))] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <div className="px-3 py-2.5 flex items-center justify-between gap-2.5">
          {/* Left: Back / Exit with Confirmation */}
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onRequestExit();
            }}
            data-testid="mobile-exit-btn"
            className="h-10 w-10 sm:w-auto sm:px-3 rounded-xl bg-[#0D213D] border border-white/15 hover:border-[#FF5D68] text-white/90 flex items-center justify-center gap-1.5 text-xs font-game font-bold shrink-0 cursor-pointer"
            aria-label="Exit auction"
          >
            <ArrowLeft className="w-4 h-4 text-[#FF5D68]" />
            <span className="hidden sm:inline">EXIT</span>
          </button>

          {/* Center: Status + Set & Progress */}
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onOpenSets(activeSetCode);
            }}
            className="h-10 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0D213D] border border-[#35C5E8]/35 min-w-0 cursor-pointer"
          >
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-game font-black uppercase shrink-0 ${
                auction.status === 'PAUSED'
                  ? 'bg-[#FFC94A] text-[#071B35]'
                  : isDemo
                  ? 'bg-[#FF8138]/20 text-[#FF8138]'
                  : isSinglePlayer
                  ? 'bg-[#35C5E8]/20 text-[#35C5E8]'
                  : connectionStatus === 'connected'
                  ? 'bg-[#B8F34A]/20 text-[#B8F34A]'
                  : isHttpSyncActive
                  ? 'bg-[#35C5E8]/20 text-[#35C5E8]'
                  : 'bg-[#FF5D68]/20 text-[#FF5D68]'
              }`}
            >
              {auction.status === 'PAUSED' ? (
                'PAUSED'
              ) : isDemo ? (
                'DEMO'
              ) : isSinglePlayer ? (
                'SOLO'
              ) : connectionStatus === 'connected' ? (
                <>
                  <Wifi className="w-2.5 h-2.5" /> LIVE
                </>
              ) : isHttpSyncActive ? (
                <>
                  <Wifi className="w-2.5 h-2.5" /> SYNC
                </>
              ) : (
                <>
                  <WifiOff className="w-2.5 h-2.5" /> OFFLINE
                </>
              )}
            </span>

            <span className="font-game font-black text-[11px] text-white whitespace-nowrap">
              {isMarqueeSetCode(activeSetCode) ? 'MARQUEE' : `SET ${activeSetCode}`}
            </span>
            <span className="font-numbers font-bold text-[11px] text-[#FFC94A] shrink-0">
              {activeSetProgress.processedOrActiveInSet}/{activeSetProgress.totalInSet}
            </span>
          </button>

          {/* Right: Pause (if host), Sound, Overflow Menu */}
          <div className="flex items-center gap-2 shrink-0">
            {isHost &&
              (auction.status === 'ACTIVE' || auction.status === 'PAUSED') && (
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="w-10 h-10 rounded-xl bg-[#0D213D] border border-[#FFC94A]/40 text-[#FFC94A] flex items-center justify-center cursor-pointer"
                  aria-label={
                    auction.status === 'PAUSED' ? 'Resume Auction' : 'Pause Auction'
                  }
                >
                  {auction.status === 'PAUSED' ? (
                    <Play className="w-4 h-4" />
                  ) : (
                    <Pause className="w-4 h-4" />
                  )}
                </button>
              )}

            <AudioControlPill compact hideSettingsButton />

            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setShowMenuSheet(true);
              }}
              data-testid="mobile-arena-menu-btn"
              className="w-10 h-10 rounded-xl bg-[#0D213D] border border-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label="Open arena options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* B. HORIZONTAL FRANCHISE PURSE STRIP */}
        <GameFranchiseBar
          franchises={auction.franchises}
          leadingFranchiseId={auction.leadingFranchiseId}
          userFranchiseId={userFranchise?.id ?? null}
          passedFranchiseIds={
            auction.status === 'ACTIVE' ? auction.passedFranchiseIds : []
          }
          aiPendingFranchiseId={
            auction.status === 'ACTIVE' ? auction.aiPendingFranchiseId : null
          }
          onInspectFranchise={(id) => {
            playSound('selection');
            onInspectFranchise(id);
          }}
        />
      </header>

      {/* ================================================= */}
      {/* PORTRAIT ARENA BODY (Visible in Portrait Only)    */}
      {/* ================================================= */}
      <main
        className={`flex-1 w-full md:max-w-3xl md:mx-auto px-3.5 pt-3.5 space-y-3.5 landscape:hidden ${
          isDemo || isSinglePlayer ? 'pb-[200px]' : 'pb-[160px]'
        }`}
      >
        {showRotateTip && (
          <div className="sm:hidden flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0D2544]/95 border border-[#35C5E8]/40 text-[11px] font-game text-[#9CE7FA]">
            <div className="flex items-center gap-2 min-w-0">
              <Smartphone className="w-3.5 h-3.5 text-[#FFC94A] shrink-0 rotate-90" />
              <span className="truncate">
                Rotate to landscape for the best live arena view.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowRotateTip(false)}
              className="p-0.5 text-white/60 hover:text-white shrink-0 cursor-pointer"
              aria-label="Dismiss rotate suggestion"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {/* C. CURRENT PLAYER SECTION (Hero Central Focus) */}
        <section
          aria-label="Current Player on the Block"
          key={activePlayer.id}
          className="relative rounded-2xl border border-[#35C5E8]/40 bg-gradient-to-b from-[#0E2442] via-[#091930] to-[#061224] p-4 shadow-[0_12px_32px_rgba(0,0,0,0.65)] animate-lot-enter"
        >
          {/* Meta Chips Row */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className="font-numbers font-black text-[10px] px-2 py-0.5 rounded-md bg-[#071B35] border border-white/15 text-[#35C5E8]">
                LOT {auction.currentPlayerIndex + 1}/{catalogPlayers.length}
              </span>
              <span
                className={`font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-md ${statusChip.cls}`}
              >
                {statusChip.label}
              </span>
              {activePlayer.auctionTier === 'MARQUEE' && (
                <span className="font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-gradient-to-r from-[#FFC94A] to-[#FF8138] text-[#071B35] shadow-sm">
                  ELITE / MARQUEE
                </span>
              )}
              {isBiddingWar && (
                <span className="font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-[#FF5D68]/25 border border-[#FF5D68]/60 text-[#FF9CA3] animate-pulse">
                  BIDDING WAR • {activeCompetitors.length} TEAMS
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isSinglePlayer && auction.soloInsight && (
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    setShowScoutSheet(true);
                  }}
                  className="px-2 py-1 rounded-lg bg-[#35C5E8]/15 border border-[#35C5E8]/45 text-[10px] font-game font-black text-[#35C5E8] flex items-center gap-1 cursor-pointer"
                >
                  <Brain className="w-3 h-3" />
                  <span>SCOUT {auction.soloInsight.overallQualityScore}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  playSound('button-click');
                  onInspectPlayer(activePlayer);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#071B35] border border-white/20 text-[10px] font-game font-bold text-white/90 flex items-center gap-1 cursor-pointer"
              >
                <Info className="w-3 h-3 text-[#FFC94A]" />
                <span>DETAILS</span>
              </button>
            </div>
          </div>

          {/* Main Player Hero Row */}
          <div className="flex items-center gap-3.5">
            {/* Avatar Card */}
            <div
              className="relative w-20 h-24 xs:w-28 xs:h-32 rounded-2xl border-2 border-[#35C5E8]/55 flex items-center justify-center shrink-0 overflow-hidden animate-avatar-pop"
              style={{
                background: `linear-gradient(180deg, ${
                  activePlayer.accentColor || '#35C5E8'
                }35 0%, #071B35 100%)`,
              }}
            >
              <CartoonPlayerArt
                name={activePlayer.name}
                role={activePlayer.role}
                playerCode={activePlayer.playerCode}
                playerTier={activePlayer.playerTier}
                cappedStatus={activePlayer.cappedStatus}
                avatarConfig={activePlayer.avatarConfig}
                profileImageUrl={activePlayer.profileImageUrl}
                accentColor={activePlayer.accentColor}
                size="md"
                isOverseas={activePlayer.isOverseas}
              />
              <span className="absolute bottom-1 inset-x-1 text-center font-game font-black text-[9px] uppercase py-0.5 rounded bg-[#071B35]/95 border border-white/20 text-[#B8F34A] truncate px-1">
                {activePlayer.role}
              </span>
            </div>

            {/* Player Identity & Key Info */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="font-game font-black text-[11px] uppercase text-[#35C5E8]">
                  {activePlayer.nationality}
                </span>
                {activePlayer.isOverseas && (
                  <span className="inline-flex items-center gap-0.5 text-[9px] font-game font-bold uppercase px-1.5 py-0.5 rounded bg-[#FFC94A]/15 text-[#FFC94A] border border-[#FFC94A]/35">
                    <Globe className="w-2.5 h-2.5" /> OS
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-0.5 text-[9px] font-game font-bold uppercase px-1.5 py-0.5 rounded border ${
                    activePlayer.cappedStatus === 'Uncapped'
                      ? 'bg-[#35C5E8]/15 text-[#35C5E8] border-[#35C5E8]/35'
                      : 'bg-[#B8F34A]/15 text-[#B8F34A] border-[#B8F34A]/35'
                  }`}
                >
                  <Award className="w-2.5 h-2.5" />
                  {activePlayer.cappedStatus || 'Capped'}
                </span>
              </div>

              <h1 className="font-display text-3xl xs:text-4xl text-white uppercase tracking-wide leading-[0.95] truncate">
                {activePlayer.name}
              </h1>

              <div className="mt-2.5 grid grid-cols-2 gap-2 text-[10px]">
                <div className="rounded-lg bg-[#071B35]/85 border border-white/10 px-2.5 py-2">
                  <span className="text-white/50 font-game uppercase block leading-none">
                    BASE PRICE
                  </span>
                  <span className="font-numbers font-black text-sm text-[#FFC94A] block mt-1">
                    {formatCrores(activePlayer.basePrice)}
                  </span>
                </div>
                <div className="rounded-lg bg-[#071B35]/85 border border-white/10 px-2.5 py-2 min-w-0">
                  <span className="text-white/50 font-game uppercase block leading-none">
                    STYLE
                  </span>
                  <span className="font-game font-bold text-[11px] text-white truncate block mt-1">
                    {activePlayer.bowlingStyle &&
                    activePlayer.bowlingStyle !== 'None'
                      ? `${activePlayer.battingStyle.split(' ')[0]} • ${
                          activePlayer.bowlingStyle
                        }`
                      : activePlayer.battingStyle}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* D. CURRENT BID & TIMER HUD PANEL */}
        <section
          aria-label="Current Bid Status"
          className={`relative overflow-hidden rounded-2xl p-4 border-2 transition-colors ${
            isCritical
              ? 'bg-[#FF5D68]/12 border-[#FF5D68] animate-timer-critical'
              : isUrgent
              ? 'bg-[#FF8138]/12 border-[#FF8138] animate-timer-urgent'
              : 'bg-[#071B35]/95 border-[#35C5E8]/35'
          }`}
        >
          {teamFlashKey > 0 && leadingFranchise && auction.currentBid !== null && (
            <div
              key={`mob-team-flash-${teamFlashKey}`}
              aria-hidden="true"
              className="absolute inset-0 rounded-2xl border-2 pointer-events-none animate-team-flash"
              style={{
                borderColor: leadingFranchise.primaryColor,
                background: `radial-gradient(circle at left center, ${leadingFranchise.primaryColor}35 0%, transparent 70%)`,
              }}
            />
          )}
          <div className="relative z-10 flex items-center justify-between gap-3.5">
            {/* Left: Current Bid + Highest Bidder */}
            <div className="min-w-0 flex-1">
              <span className="font-game font-black text-[10px] uppercase tracking-wider text-white/60 block">
                {auction.currentBid !== null
                  ? 'CURRENT HIGHEST BID'
                  : 'OPENING BID'}
              </span>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mt-0.5">
                <span
                  key={flashKey}
                  className={`font-numbers font-black text-2xl xs:text-3xl leading-none whitespace-nowrap inline-block ${
                    auction.currentBid !== null
                      ? 'text-[#B8F34A] animate-bid-pop'
                      : 'text-white/80'
                  }`}
                >
                  {auction.currentBid !== null
                    ? formatCrores(auction.currentBid)
                    : formatCrores(activePlayer.basePrice)}
                </span>
                {auction.currentBid === null && (
                  <span className="text-[10px] font-game text-white/55 uppercase whitespace-nowrap">
                    No bids yet
                  </span>
                )}
              </div>

              {leadingFranchise ? (
                <div className="mt-1.5 flex items-center gap-1.5 min-w-0">
                  <FranchiseBadge
                    shortName={leadingFranchise.shortName}
                    primaryColor={leadingFranchise.primaryColor}
                    secondaryColor={leadingFranchise.secondaryColor}
                    textColor={leadingFranchise.textColor}
                    size="xs"
                    isActive={isLotActive}
                  />
                  <span className="font-game font-black text-xs text-white truncate">
                    {isPendingBid ? (
                      <span
                        data-testid="mobile-optimistic-bid-pending"
                        className="text-[#FFC94A] animate-pulse"
                      >
                        {leadingFranchise.shortName} (CONFIRMING...)
                      </span>
                    ) : (
                      <>
                        {leadingFranchise.shortName}
                        {leadingFranchise.id === userFranchise?.id
                          ? ' (YOU)'
                          : leadingFranchise.isAi
                          ? ' (AI)'
                          : ''}
                      </>
                    )}
                  </span>
                </div>
              ) : (
                <span className="mt-1.5 block text-[11px] font-game text-[#35C5E8]">
                  Tap BID to open at {formatCrores(activePlayer.basePrice)}
                </span>
              )}
            </div>

            {/* Right: Timer + Next Bid Increment */}
            <div className="w-[132px] shrink-0 rounded-xl bg-[#0B1E38] border border-white/12 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-game font-bold text-white/60 uppercase flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#35C5E8]" />
                  TIMER
                </span>
                <span
                  className={`font-numbers font-black text-xl leading-none ${
                    isCritical
                      ? 'text-[#FF5D68] animate-pulse'
                      : isUrgent
                      ? 'text-[#FF8138]'
                      : 'text-[#B8F34A]'
                  }`}
                >
                  {auction.remainingSeconds}s
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-[#071B35] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 rounded-full ${
                    isCritical
                      ? 'bg-[#FF5D68]'
                      : isUrgent
                      ? 'bg-[#FF8138]'
                      : 'bg-[#B8F34A]'
                  }`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[10px] pt-0.5">
                {isCritical ? (
                  <span
                    data-testid="mobile-timer-final-3s"
                    className="font-game font-black uppercase text-[#FF5D68] animate-pulse"
                  >
                    FINAL {auction.remainingSeconds}s!
                  </span>
                ) : (
                  <span className="font-game text-white/55">NEXT</span>
                )}
                <span className="font-numbers font-black text-[#FFC94A]">
                  {formatCrores(auction.nextValidBid)}
                  {auction.currentBid !== null && (
                    <span className="text-[9px] text-[#35C5E8] ml-1">
                      (+{formatCrores(activeIncrement)})
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* F. COMPACT AUCTION ACTIVITY FEED */}
        <section
          aria-label="Live Auction Activity"
          className="rounded-2xl p-2.5 bg-[#071B35]/90 border border-white/12 space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="font-game font-black text-[10px] uppercase tracking-wider text-white/70 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#B8F34A]" />
              LIVE ACTIVITY
            </span>
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setShowActivitySheet(true);
              }}
              data-testid="mobile-open-activity-btn"
              className="text-[11px] font-game font-bold text-[#35C5E8] flex items-center gap-0.5 cursor-pointer"
            >
              <span>All Feed &amp; Sold</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentEvents.length === 0 ? (
            <p className="text-[11px] font-game text-white/50 py-1">
              Waiting for opening bid...
            </p>
          ) : (
            <div className="space-y-1">
              {recentEvents.map((evt, idx) => {
                const franchise = evt.franchiseId
                  ? auction.franchises.find((f) => f.id === evt.franchiseId)
                  : undefined;
                const isLatest = idx === 0;
                return (
                  <div
                    key={evt.id}
                    className={`px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[11px] ${
                      isLatest
                        ? 'bg-[#102542] border border-[#35C5E8]/40 text-white font-bold animate-feed-slide-in'
                        : 'bg-[#0B1A30]/70 text-white/70'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {franchise && (
                        <span
                          className="px-1.5 py-0.2 rounded text-[9px] font-game font-black shrink-0"
                          style={{
                            backgroundColor: franchise.primaryColor,
                            color: franchise.textColor,
                          }}
                        >
                          {franchise.shortName}
                        </span>
                      )}
                      <span className="font-game truncate">{evt.message}</span>
                    </div>
                    <span className="font-numbers text-[9px] text-white/45 shrink-0">
                      {evt.timestamp}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* G. UPCOMING PLAYERS COMPACT HORIZONTAL STRIP */}
        <section
          aria-label="Upcoming Players"
          className="rounded-2xl p-2.5 bg-[#071B35]/90 border border-white/12 space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="font-game font-black text-[10px] uppercase tracking-wider text-white/70">
              SET {activeSetCode} UPCOMING PLAYERS
            </span>
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                onOpenSets(activeSetCode);
              }}
              className="text-[11px] font-game font-bold text-[#FFC94A] cursor-pointer"
            >
              All Sets →
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {upcomingSetPlayers.map(({ player, lotStatus, soldPrice }) => {
              const isCurrent = player.id === activePlayer.id;
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onInspectPlayer(player)}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border shrink-0 text-left cursor-pointer ${
                    isCurrent
                      ? 'bg-[#173A5E] border-[#B8F34A]'
                      : 'bg-[#0B1E38] border-white/12 hover:border-[#35C5E8]/50'
                  }`}
                >
                  <div className="w-7 h-8 rounded-lg bg-[#071B35] overflow-hidden flex items-center justify-center shrink-0">
                    <CartoonPlayerArt
                      name={player.name}
                      role={player.role}
                      playerCode={player.playerCode}
                      playerTier={player.playerTier}
                      cappedStatus={player.cappedStatus}
                      avatarConfig={player.avatarConfig}
                      accentColor={player.accentColor}
                      size="xs"
                      isOverseas={player.isOverseas}
                    />
                  </div>
                  <div className="min-w-0">
                    <span className="font-game font-black text-[11px] text-white block truncate max-w-[95px]">
                      {player.name}
                    </span>
                    <span className="font-numbers text-[9px] text-[#FFC94A] block">
                      {isCurrent
                        ? 'LIVE NOW'
                        : lotStatus === 'SOLD' && soldPrice
                        ? `SOLD ${formatCrores(soldPrice)}`
                        : `${player.role.slice(0, 3).toUpperCase()} • ${formatCrores(
                            player.basePrice
                          )}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* H. MY FRANCHISE QUICK ACCESS BAR (Opens Bottom Sheet) */}
        {userFranchise && (
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onInspectFranchise(userFranchise.id);
            }}
            data-testid="mobile-my-franchise-btn"
            className="w-full min-h-[56px] rounded-2xl p-3.5 bg-[#071B35]/95 border-2 flex items-center justify-between gap-3 cursor-pointer text-left"
            style={{ borderColor: userFranchise.primaryColor }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FranchiseBadge
                shortName={userFranchise.shortName}
                primaryColor={userFranchise.primaryColor}
                secondaryColor={userFranchise.secondaryColor}
                textColor={userFranchise.textColor}
                size="sm"
                isActive={true}
              />
              <div className="min-w-0">
                <span className="font-game font-black text-xs text-white uppercase block truncate">
                  MY SQUAD • {userFranchise.shortName}
                </span>
                <span className="font-numbers text-[11px] text-[#B8F34A] font-bold block">
                  {formatCrores(userFranchise.purse)} Left •{' '}
                  {userFranchise.slotsFilled}/{userFranchise.totalSlots} Players
                </span>
              </div>
            </div>
            <span className="shrink-0 px-2.5 py-1 rounded-xl bg-[#102542] border border-[#35C5E8]/40 text-[11px] font-game font-bold text-[#35C5E8] flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5" />
              <span>VIEW</span>
            </span>
          </button>
        )}
      </main>

      {/* ================================================= */}
      {/* E. FIXED BOTTOM BIDDING CONTROLS (PORTRAIT ONLY)  */}
      {/* ================================================= */}
      <div className="landscape:hidden fixed bottom-0 inset-x-0 z-30 bg-[#051020]/96 border-t-2 border-[#35C5E8]/30 backdrop-blur-lg px-3.5 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] shadow-[0_-12px_36px_rgba(0,0,0,0.85)]">
        <div className="w-full md:max-w-3xl md:mx-auto space-y-2.5">
        {/* Status / Feedback Pill */}
        {feedbackBanner ? (
          <div
            role="status"
            className={`px-3 py-1 rounded-lg border text-[11px] font-game font-bold flex items-center gap-1.5 ${
              feedbackBanner.type === 'error'
                ? 'bg-[#FF5D68]/20 border-[#FF5D68]/50 text-[#FF9CA3]'
                : feedbackBanner.type === 'success'
                ? 'bg-[#B8F34A]/20 border-[#B8F34A]/50 text-[#B8F34A]'
                : 'bg-[#35C5E8]/20 border-[#35C5E8]/50 text-[#84E2F7]'
            }`}
          >
            {feedbackBanner.type === 'error' ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">{feedbackBanner.message}</span>
          </div>
        ) : bidDisabledReason ? (
          <div className="text-center text-[11px] font-game font-bold text-[#FFC94A] truncate">
            {bidDisabledReason}
          </div>
        ) : null}

        {/* Primary BID + PASS Row */}
        <div className="flex items-stretch gap-2.5">
          <div className="relative flex-1 flex">
            {acceptedPulseKey > 0 && isLeading && !isPendingBid && isLotActive && (
              <span
                key={`mob-accepted-ring-${acceptedPulseKey}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-[#B8F34A] animate-bid-accepted-ring"
              />
            )}
            <button
              type="button"
              disabled={!canBid}
              onClick={handleSafePlaceBid}
              data-testid="mobile-bid-btn"
              className={`arcade-btn touch-manipulation select-none flex-1 min-h-[56px] px-4 text-base sm:text-lg flex items-center justify-center gap-2 tracking-wide transition-transform duration-100 ${
                isPendingBid
                  ? 'bg-[#FFC94A]/20 text-[#FFC94A] border-2 border-[#FFC94A] cursor-wait'
                  : canBid
                  ? 'arcade-btn-green hover:-translate-y-0.5 active:scale-[0.97]'
                  : 'bg-[#101C32] text-white/40 border-white/15 shadow-none cursor-not-allowed active:transform-none'
              }`}
            >
            {isPendingBid ? (
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            ) : (
              <Gavel className="w-5 h-5 shrink-0" />
            )}
            <span className="truncate">
              {isPendingBid
                ? `PLACING ${formatCrores(auction.currentBid ?? auction.nextValidBid)}...`
                : isLeading
                ? 'TOP BIDDER'
                : !canAfford && userFranchise && isLotActive
                ? 'LOW PURSE'
                : `BID ${formatCrores(auction.nextValidBid)}`}
            </span>
          </button>
          </div>

          <button
            type="button"
            disabled={!canPass}
            onClick={() => {
              if (!canPass) return;
              onPass();
            }}
            data-testid="mobile-pass-btn"
            className={`arcade-btn touch-manipulation select-none min-w-[104px] min-h-[56px] px-4 text-xs font-black flex items-center justify-center gap-1.5 ${
              canPass
                ? 'arcade-btn-dark text-white/90 border-white/25 hover:border-[#FF8138]'
                : 'bg-[#0B1628] text-white/35 border-white/10 shadow-none cursor-not-allowed active:transform-none'
            }`}
          >
            <SkipForward className="w-4 h-4 shrink-0" />
            <span>{hasPassed ? 'PASSED' : 'PASS'}</span>
          </button>
        </div>

        {/* AI Status + Optional Solo Drop Hammer Row */}
        {(isSinglePlayer || auction.franchises.some((f) => f.isAi)) && isLotActive && (
          <div className="flex items-center justify-between gap-2.5 pt-1 text-[11px] font-game">
            <span className="text-[#38BDF8] font-bold truncate">
              {aiPendingFranchise
                ? `${aiPendingFranchise.shortName} AI thinking...`
                : `${
                    auction.franchises.filter((f) => f.isAi).length || aiOpponentCount
                  } AI (${(aiDifficulty ?? 'medium').toUpperCase()}) active`}
            </span>
            {isSinglePlayer && onSinglePlayerDropHammer && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onSinglePlayerDropHammer}
                className="min-h-[48px] px-4 py-2 rounded-xl bg-[#10223E] border border-[#C7F36B]/45 text-[#C7F36B] font-black uppercase text-xs shrink-0 cursor-pointer disabled:opacity-40"
              >
                DROP HAMMER
              </button>
            )}
          </div>
        )}

        {/* Host Next Player / Re-Auction (visible if Sold/Unsold overlay was dismissed) */}
        {!isDemo &&
          isHost &&
          (auction.status === 'SOLD' || auction.status === 'UNSOLD') &&
          onNextPlayer && (
            <div className="flex items-center justify-between gap-2.5 pt-1">
              {auction.status === 'UNSOLD' && onReAuction && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onReAuction}
                  className="min-h-[48px] px-4 rounded-xl bg-[#FF8138]/20 border border-[#FF8138]/55 text-[#FF8138] font-game font-black text-xs uppercase cursor-pointer disabled:opacity-40"
                >
                  RE-AUCTION
                </button>
              )}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onNextPlayer}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#35C5E8]/20 border border-[#35C5E8]/55 text-[#35C5E8] font-game font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <span>NEXT PLAYER</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

        {/* Demo Mode Controls */}
        {isDemo && (
          <div className="grid grid-cols-3 gap-1.5 pt-0.5">
            {onSimulateRivalBid && (
              <button
                type="button"
                disabled={!isLotActive}
                onClick={onSimulateRivalBid}
                className="py-1.5 px-2 rounded-lg bg-[#FF8138]/20 border border-[#FF8138]/50 text-[#FF8138] font-game font-black text-[10px] uppercase flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Swords className="w-3 h-3" />
                <span>Rival Bid</span>
              </button>
            )}
            {onDemoDropHammer && (
              <button
                type="button"
                disabled={!isLotActive}
                onClick={onDemoDropHammer}
                className="py-1.5 px-2 rounded-lg bg-[#B8F34A]/15 border border-[#B8F34A]/45 text-[#B8F34A] font-game font-black text-[10px] uppercase cursor-pointer disabled:opacity-40"
              >
                End Lot
              </button>
            )}
            {onDemoNextPlayer && (
              <button
                type="button"
                onClick={onDemoNextPlayer}
                className="py-1.5 px-2 rounded-lg bg-[#35C5E8]/15 border border-[#35C5E8]/45 text-[#35C5E8] font-game font-black text-[10px] uppercase flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
        </div>
      </div>

      {/* ================================================= */}
      {/* LANDSCAPE MOBILE ARENA (Visible in Landscape)     */}
      {/* ================================================= */}
      <main className="hidden landscape:grid lg:hidden grid-cols-12 gap-2.5 py-2 flex-1 min-h-0 overflow-y-auto pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {/* Left Column (7 cols): Player Stage + Compact Feed/Queue */}
        <div className="col-span-7 flex flex-col gap-2 min-w-0">
          <div
            key={`land-${activePlayer.id}`}
            className="rounded-2xl border-2 border-[#35C5E8]/45 bg-[#091930]/95 p-2.5 flex items-center gap-3"
          >
            <div className="w-20 h-24 rounded-xl bg-[#071B35] border border-[#35C5E8]/45 flex items-center justify-center shrink-0 overflow-hidden">
              <CartoonPlayerArt
                name={activePlayer.name}
                role={activePlayer.role}
                playerCode={activePlayer.playerCode}
                playerTier={activePlayer.playerTier}
                cappedStatus={activePlayer.cappedStatus}
                avatarConfig={activePlayer.avatarConfig}
                profileImageUrl={activePlayer.profileImageUrl}
                accentColor={activePlayer.accentColor}
                size="md"
                isOverseas={activePlayer.isOverseas}
              />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-numbers text-[10px] font-bold text-[#35C5E8]">
                  LOT {auction.currentPlayerIndex + 1}/{catalogPlayers.length} •{' '}
                  {activePlayer.nationality}
                </span>
                <button
                  type="button"
                  onClick={() => onInspectPlayer(activePlayer)}
                  className="text-[10px] font-game font-bold text-[#FFC94A] underline cursor-pointer"
                >
                  Info
                </button>
              </div>
              <h2 className="font-display text-2xl text-white uppercase tracking-wide leading-none truncate mt-0.5">
                {activePlayer.name}
              </h2>
              <div className="flex items-center gap-2 mt-1 text-[10px] font-game text-white/75 flex-wrap">
                {activePlayer.auctionTier === 'MARQUEE' && (
                  <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-[#FFC94A] to-[#FF8138] text-[#071B35] font-black uppercase">
                    MARQUEE
                  </span>
                )}
                <span className="px-1.5 py-0.5 rounded bg-[#071B35] text-[#B8F34A] font-black">
                  {activePlayer.role}
                </span>
                <span>Base {formatCrores(activePlayer.basePrice)}</span>
                {activePlayer.isOverseas && (
                  <span className="text-[#FFC94A] font-bold">OS</span>
                )}
                {isBiddingWar && (
                  <span className="text-[#FF8138] font-black uppercase">
                    • {activeCompetitors.length} IN RACE
                  </span>
                )}
              </div>
              {latestCommentary && (
                <p className="mt-1 text-[10px] font-game text-[#35C5E8] truncate">
                  {latestCommentary}
                </p>
              )}
            </div>
          </div>

          {/* Landscape Switchable Mini Feed / Upcoming */}
          <div className="rounded-2xl bg-[#071B35]/90 border border-white/12 p-2 flex-1 flex flex-col min-h-[110px]">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setLandscapeFeedTab('feed')}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-game font-black uppercase cursor-pointer ${
                    landscapeFeedTab === 'feed'
                      ? 'bg-[#35C5E8] text-[#071B35]'
                      : 'text-white/60'
                  }`}
                >
                  Activity
                </button>
                <button
                  type="button"
                  onClick={() => setLandscapeFeedTab('upcoming')}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-game font-black uppercase cursor-pointer ${
                    landscapeFeedTab === 'upcoming'
                      ? 'bg-[#FFC94A] text-[#071B35]'
                      : 'text-white/60'
                  }`}
                >
                  Upcoming
                </button>
              </div>
              {userFranchise && (
                <button
                  type="button"
                  onClick={() => onInspectFranchise(userFranchise.id)}
                  className="text-[10px] font-game font-bold text-[#B8F34A] cursor-pointer"
                >
                  {userFranchise.shortName}: {formatCrores(userFranchise.purse)} •{' '}
                  {userFranchise.slotsFilled}/{userFranchise.totalSlots} →
                </button>
              )}
            </div>

            {landscapeFeedTab === 'feed' ? (
              <div className="space-y-1 overflow-y-auto max-h-24">
                {recentEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="text-[10px] font-game text-white/80 truncate bg-[#0B1E38] px-2 py-1 rounded-lg"
                  >
                    {evt.message}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {upcomingSetPlayers.slice(0, 8).map(({ player }) => (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => onInspectPlayer(player)}
                    className="px-2 py-1 rounded-lg bg-[#0B1E38] border border-white/10 text-left shrink-0 cursor-pointer"
                  >
                    <span className="font-game font-bold text-[10px] text-white block truncate max-w-[85px]">
                      {player.name}
                    </span>
                    <span className="font-numbers text-[9px] text-[#FFC94A]">
                      {formatCrores(player.basePrice)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column (5 cols): Bid Status + Timer + Controls */}
        <div className="col-span-5 flex flex-col justify-between gap-2 rounded-2xl bg-[#071B35]/95 border-2 border-[#35C5E8]/40 p-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[9px] font-game uppercase text-white/55 block">
                {auction.currentBid !== null ? 'HIGHEST BID' : 'BASE PRICE'}
              </span>
              <span className="font-numbers font-black text-2xl text-[#B8F34A] leading-none">
                {auction.currentBid !== null
                  ? formatCrores(auction.currentBid)
                  : formatCrores(activePlayer.basePrice)}
              </span>
              <span className="text-[10px] font-game text-white/80 block mt-0.5 truncate">
                {leadingFranchise
                  ? `${leadingFranchise.shortName} Leading`
                  : 'No bids yet'}
              </span>
            </div>

            <div className="text-right">
              <span
                className={`font-numbers font-black text-xl leading-none ${
                  isCritical
                    ? 'text-[#FF5D68] animate-pulse'
                    : isUrgent
                    ? 'text-[#FF8138]'
                    : 'text-[#B8F34A]'
                }`}
              >
                {auction.remainingSeconds}s
              </span>
              {isCritical && (
                <span
                  data-testid="mobile-landscape-final-3s"
                  className="block text-[9px] font-game font-black uppercase text-[#FF5D68] animate-pulse"
                >
                  FINAL {auction.remainingSeconds}s!
                </span>
              )}
              <span className="block text-[9px] font-numbers text-[#FFC94A]">
                Next {formatCrores(auction.nextValidBid)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            {bidDisabledReason && (
              <p className="text-[10px] font-game text-[#FFC94A] text-center truncate">
                {bidDisabledReason}
              </p>
            )}
            <button
              type="button"
              disabled={!canBid}
              onClick={handleSafePlaceBid}
              data-testid="mobile-landscape-bid-btn"
              className={`arcade-btn touch-manipulation select-none w-full py-2.5 px-3 text-sm min-h-[48px] flex items-center justify-center gap-1.5 transition-transform duration-75 ${
                isPendingBid
                  ? 'bg-[#FFC94A]/20 text-[#FFC94A] border-2 border-[#FFC94A] cursor-wait'
                  : canBid
                  ? 'arcade-btn-green active:scale-[0.98]'
                  : 'bg-[#101C32] text-white/40 border-white/15 shadow-none cursor-not-allowed'
              }`}
            >
              {isPendingBid ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Gavel className="w-4 h-4" />
              )}
              <span>
                {isPendingBid
                  ? `PLACING ${formatCrores(auction.currentBid ?? auction.nextValidBid)}...`
                  : isLeading
                  ? 'TOP BIDDER'
                  : `BID ${formatCrores(auction.nextValidBid)}`}
              </span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canPass}
                onClick={onPass}
                className={`arcade-btn touch-manipulation select-none flex-1 py-2 px-2 text-xs min-h-[48px] ${
                  canPass
                    ? 'arcade-btn-dark text-white'
                    : 'bg-[#0B1628] text-white/35 border-white/10 shadow-none cursor-not-allowed'
                }`}
              >
                {hasPassed ? 'PASSED' : 'PASS'}
              </button>
              {isSinglePlayer && isLotActive && onSinglePlayerDropHammer && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onSinglePlayerDropHammer}
                  className="arcade-btn arcade-btn-dark px-3 py-2 text-[10px] min-h-[48px] text-[#B8F34A] border-[#B8F34A]/40"
                >
                  HAMMER
                </button>
              )}
              {!isDemo &&
                isHost &&
                (auction.status === 'SOLD' || auction.status === 'UNSOLD') &&
                onNextPlayer && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={onNextPlayer}
                    className="arcade-btn arcade-btn-cyan px-3 py-2 text-[10px] min-h-[48px] flex items-center gap-1"
                  >
                    <span>NEXT</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
            </div>
          </div>
        </div>
      </main>

      {/* ================================================= */}
      {/* MOBILE BOTTOM SHEETS (ACTIVITY, SCOUT, MENU)      */}
      {/* ================================================= */}
      <BottomSheet
        isOpen={showActivitySheet}
        onClose={() => setShowActivitySheet(false)}
        title="AUCTION FEED & SOLD LOG"
        subtitle={`Room #${roomCode} • Live Timeline & Set O`}
        accentColor="#B8F34A"
      >
        <GameActivitySidebar
          activity={auction.activity}
          franchises={auction.franchises}
          playersCatalog={catalogPlayers}
          setOUnSoldLog={auction.setOUnSoldLog}
          isDemo={isDemo}
          onInspectPlayer={(p) => {
            setShowActivitySheet(false);
            onInspectPlayer(p);
          }}
        />
      </BottomSheet>

      {isSinglePlayer && auction.soloInsight && (
        <BottomSheet
          isOpen={showScoutSheet}
          onClose={() => setShowScoutSheet(false)}
          title="CRICKET SCOUT INTEL"
          subtitle={`${activePlayer.name} • Fit & AI Explanations`}
          accentColor="#35C5E8"
        >
          <SoloAiInsightPanel
            insight={auction.soloInsight}
            playerName={activePlayer.name}
            primaryRole={activePlayer.role}
            userFranchise={userFranchise}
            activity={auction.activity}
          />
        </BottomSheet>
      )}

      <BottomSheet
        isOpen={showMenuSheet}
        onClose={() => setShowMenuSheet(false)}
        title="ARENA OPTIONS"
        subtitle={`Room #${roomCode}`}
        accentColor="#35C5E8"
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onCopyRoomCode();
            }}
            className="w-full p-3.5 rounded-2xl bg-[#0B1E38] border border-white/15 flex items-center justify-between text-left cursor-pointer"
          >
            <div>
              <span className="text-[10px] font-game text-white/55 uppercase block">
                ROOM CODE
              </span>
              <span className="font-numbers font-black text-lg text-[#FFC94A]">
                #{roomCode}
              </span>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-[#102542] border border-[#35C5E8]/40 text-xs font-game font-bold text-[#35C5E8] flex items-center gap-1.5">
              {copiedCode ? <Check className="w-3.5 h-3.5 text-[#B8F34A]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'COPIED' : 'COPY'}</span>
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowMenuSheet(false);
                onOpenComparison();
              }}
              className="p-3 rounded-2xl bg-[#0B1E38] border border-[#B8F34A]/40 text-left flex items-center gap-2.5 cursor-pointer"
            >
              <BarChart3 className="w-5 h-5 text-[#B8F34A] shrink-0" />
              <div>
                <span className="font-game font-black text-xs text-white block">
                  TEAM STANDINGS
                </span>
                <span className="text-[10px] text-white/60">
                  Compare all squads
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowMenuSheet(false);
                onOpenParticipants();
              }}
              className="p-3 rounded-2xl bg-[#0B1E38] border border-[#35C5E8]/40 text-left flex items-center gap-2.5 cursor-pointer"
            >
              <Users className="w-5 h-5 text-[#35C5E8] shrink-0" />
              <div>
                <span className="font-game font-black text-xs text-white block">
                  {isSinglePlayer ? 'AI RIVALS' : 'MANAGERS'}
                </span>
                <span className="text-[10px] text-white/60">
                  {isSinglePlayer
                    ? `1 + ${aiOpponentCount} AI`
                    : `${onlineCount}/${totalParticipants} Online`}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowMenuSheet(false);
                onOpenSets(null);
              }}
              className="p-3 rounded-2xl bg-[#0B1E38] border border-[#FFC94A]/40 text-left flex items-center gap-2.5 cursor-pointer"
            >
              <Layers className="w-5 h-5 text-[#FFC94A] shrink-0" />
              <div>
                <span className="font-game font-black text-xs text-white block">
                  SETS (A–P &amp; O)
                </span>
                <span className="text-[10px] text-white/60">
                  Preview player sets
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowMenuSheet(false);
                onOpenGuide();
              }}
              className="p-3 rounded-2xl bg-[#0B1E38] border border-white/15 text-left flex items-center gap-2.5 cursor-pointer"
            >
              <HelpCircle className="w-5 h-5 text-[#35C5E8] shrink-0" />
              <div>
                <span className="font-game font-black text-xs text-white block">
                  RULES &amp; GUIDE
                </span>
                <span className="text-[10px] text-white/60">
                  Increments &amp; limits
                </span>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowMenuSheet(false);
                setIsSettingsOpen(true);
              }}
              className="p-3 rounded-2xl bg-[#0B1E38] border border-white/15 flex items-center justify-center gap-2 text-xs font-game font-bold text-white/85 cursor-pointer"
            >
              <Sliders className="w-4 h-4 text-[#FFC94A]" />
              <span>SOUND MIXER</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowMenuSheet(false);
                onOpenFeedback();
              }}
              className="p-3 rounded-2xl bg-[#0B1E38] border border-white/15 flex items-center justify-center gap-2 text-xs font-game font-bold text-white/85 cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4 text-[#35C5E8]" />
              <span>FEEDBACK</span>
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
