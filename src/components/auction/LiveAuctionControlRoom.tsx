'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LogOut,
  Activity,
  Users,
  HelpCircle,
  Copy,
  Check,
  Pause,
  Play,
  RefreshCw,
  AlertCircle,
  Wifi,
  WifiOff,
  X,
  Layers,
  BarChart3,
  BookOpen,
  Shield,
  ArrowRight,
  MessageSquarePlus,
} from 'lucide-react';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { MobileAuctionArena } from '@/components/auction/MobileAuctionArena';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { GameFranchiseBar } from '@/components/auction/GameFranchiseBar';
import { GamePlayerStage } from '@/components/auction/GamePlayerStage';
import { GameBiddingPanel } from '@/components/auction/GameBiddingPanel';
import { GameActivitySidebar } from '@/components/auction/GameActivitySidebar';
import { SoloAiInsightPanel } from '@/components/auction/SoloAiInsightPanel';
import { GameBottomQueue } from '@/components/auction/GameBottomQueue';
import { GameSoldOverlay } from '@/components/auction/GameSoldOverlay';
import { GameUnsoldOverlay } from '@/components/auction/GameUnsoldOverlay';
import { SetCompletionOverlay } from '@/components/auction/SetCompletionOverlay';
import { PoolBriefingScreen } from '@/components/auction/PoolBriefingScreen';
import { PreAuctionOnboardingScreen } from '@/components/auction/onboarding/PreAuctionOnboardingScreen';
import { AuctionCountdownOverlay } from '@/components/auction/AuctionCountdownOverlay';
import { PlayerProfileModal } from '@/components/auction/PlayerProfileModal';
import { MyFranchiseDrawer } from '@/components/auction/MyFranchiseDrawer';
import { MyFranchisePanel } from '@/components/auction/MyFranchisePanel';
import { FinalAuctionSummaryModal } from '@/components/auction/FinalAuctionSummaryModal';
import { ParticipantsDrawer } from '@/components/auction/ParticipantsDrawer';
import { AuctionHowToPlayModal } from '@/components/auction/AuctionHowToPlayModal';
import { SetOverviewBrowser } from '@/components/sets/SetOverviewBrowser';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { AudioControlPill } from '@/components/audio/AudioControlPill';
import { FeedbackModal } from '@/components/common/FeedbackModal';
import { useAudio } from '@/context/AudioContext';
import { FRANCHISE_CATALOG, normalizeFranchiseId } from '@/lib/franchises';
import { buildInitialDemoAuction } from '@/lib/demo-auction';
import {
  calculateNextValidBid,
  compareSequentialPlayerOrder,
  croresToLakhs,
  findNextMainSetCode,
  getNextBidIncrement,
  getSetMeta,
  INITIAL_PURSE_CRORES,
  isMarqueeSetCode,
  isRulesVersionCurrent,
  lakhsToCrores,
  PRE_AUCTION_RULES,
} from '@/lib/auction-rules';
import {
  buildSetOverviewsFromPlayers,
  toSetOverviewPlayer,
} from '@/lib/set-overview';
import { buildPoolBriefingData } from '@/lib/pool-briefing';
import { isInitialSessionOnboarding } from '@/lib/pre-auction-onboarding';
import {
  mapSessionPlayerToUiPlayer,
  mapSessionToAuctionStateSnapshot,
} from '@/lib/auction-mappers';
import {
  completeRoomPoolIntroApi,
  enterSetApi,
  fetchAuctionSessionApi,
  fetchRoomApi,
  isSanitizedRoomPreview,
  fetchSocketTokenApi,
  isTransientApiError,
  nextRoomPlayerApi,
  passRoomLotApi,
  pauseRoomAuctionApi,
  placeRoomBidApi,
  reauctionRoomLotApi,
  resolveRoomLotApi,
  startRoomPoolIntroApi,
  triggerRoomAiTickApi,
} from '@/lib/api/rooms-client';
import {
  fetchSinglePlayerSessionApi,
  singlePlayerAiTickApi,
  singlePlayerBidApi,
  singlePlayerCompletePoolIntroApi,
  singlePlayerEnterSetApi,
  singlePlayerNextPlayerApi,
  singlePlayerPassApi,
  singlePlayerPauseApi,
  singlePlayerReauctionApi,
  singlePlayerResolveLotApi,
  singlePlayerStartPoolIntroApi,
} from '@/lib/api/single-player-client';
import { useRoomSocket, type SocketConnectionStatus } from '@/lib/realtime/use-room-socket';
import type { CompactBidDelta } from '@/lib/services/auction-service';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type {
  AuctionActivityItem,
  AuctionStateSnapshot,
  AuctionTimerPayload,
  CompletedSetSummary,
  NextSetSummary,
} from '@/lib/realtime/auction-types';
import type { Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';

interface LiveAuctionControlRoomProps {
  initialRoomCode?: string;
  mode?: 'live' | 'demo' | 'single-player';
  initialSetCode?: string;
}

function formatTimeNow(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
}

export function LiveAuctionControlRoom({
  initialRoomCode = 'BID2026',
  mode = 'live',
  initialSetCode,
}: LiveAuctionControlRoomProps) {
  const isDemo = mode === 'demo';
  const [detectedSinglePlayer, setDetectedSinglePlayer] = useState(
    mode === 'single-player'
  );
  const isSinglePlayer = !isDemo && (mode === 'single-player' || detectedSinglePlayer);
  const normalizedCode = initialRoomCode.toUpperCase().replace(/^#/, '');
  const router = useRouter();

  const {
    playSound,
    playCountdownTickForSecond,
    resetCountdownDedupe,
    stopCountdown,
    stopMusic,
  } = useAudio();
  const staggeredAudioTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (staggeredAudioTimerRef.current) {
        clearTimeout(staggeredAudioTimerRef.current);
        staggeredAudioTimerRef.current = null;
      }
    };
  }, []);

  // Room & Multiplayer State (Live mode)
  const [room, setRoom] = useState<PublicRoomSnapshot | null>(null);
  const [currentParticipantId, setCurrentParticipantId] = useState<string | null>(null);
  const [socketToken, setSocketToken] = useState<string | null>(null);
  const [isLoadingRoom, setIsLoadingRoom] = useState<boolean>(!isDemo);
  const [isWakingDatabase, setIsWakingDatabase] = useState<boolean>(false);
  const [roomLoadError, setRoomLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [dbReconnectNotice, setDbReconnectNotice] = useState<string | null>(null);

  // Authoritative / Demo Auction State
  const [demoUserFranchiseId, setDemoUserFranchiseId] = useState<string>('rcb');
  const [demoUsername, setDemoUsername] = useState<string>('DemoCaptain');
  const [demoRulesChecked, setDemoRulesChecked] = useState<boolean>(false);
  const [demoGateCompleted, setDemoGateCompleted] = useState<boolean>(false);
  const [initialDemoBundle] = useState(() =>
    isDemo
      ? buildInitialDemoAuction(normalizedCode, 'rcb', initialSetCode)
      : null
  );
  const [sessionPlayers, setSessionPlayers] = useState<Player[]>(() =>
    isDemo && initialDemoBundle ? initialDemoBundle.catalog : []
  );
  const [sessionInitialized, setSessionInitialized] = useState<boolean>(isDemo);
  const [auction, setAuction] = useState<AuctionStateSnapshot | null>(() =>
    isDemo && initialDemoBundle ? initialDemoBundle.auction : null
  );

  // UI Panels & Modals
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);
  const [inspectedFranchiseId, setInspectedFranchiseId] = useState<string | null>(null);
  const [showParticipantsDrawer, setShowParticipantsDrawer] = useState<boolean>(false);
  const [showMobileActivity, setShowMobileActivity] = useState<boolean>(false);
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);
  const [showSetsModal, setShowSetsModal] = useState<boolean>(false);
  const [showComparisonModal, setShowComparisonModal] = useState<boolean>(false);
  const [setsModalInitialCode, setSetsModalInitialCode] = useState<string | null>(null);
  const [isEnteringSet, setIsEnteringSet] = useState<boolean>(false);
  const [overlayDismissedLotId, setOverlayDismissedLotId] = useState<string | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState<boolean>(false);

  // Feedback, Copy & Toasts
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [pendingUserBid, setPendingUserBid] = useState<{
    lotKey: string;
    expectedAmount: number;
    franchiseId: string;
    nextValidBid: number;
    bidIncrement: number;
    previousBid: number | null;
    previousLeadingFranchiseId: string | null;
  } | null>(null);
  const [isStartingPoolIntro, setIsStartingPoolIntro] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [presenceToast, setPresenceToast] = useState<string | null>(null);

  // Audio & clock-sync refs to avoid duplicate sounds and browser clock skew
  const prevStateRef = useRef<{
    playerId: string | null;
    bid: number | null;
    leadingId: string | null;
    status: string | null;
  }>({ playerId: null, bid: null, leadingId: null, status: null });
  const introStartInFlightRef = useRef(false);
  const introCompleteInFlightRef = useRef(false);
  const serverClockOffsetMsRef = useRef<number>(0);
  const singlePlayerResolvingRef = useRef<string | null>(null);
  const bidInFlightRef = useRef<boolean>(false);
  const pendingBidRequestRef = useRef<{
    lotKey: string;
    expectedAmount: number;
    requestId: string;
  } | null>(null);
  const recoveringSessionRef = useRef<Promise<boolean> | null>(null);
  const nextPlayerInFlightRef = useRef<string | null>(null);
  const prevConnectionStatusRef = useRef<SocketConnectionStatus>('disconnected');

  const syncServerClockOffset = useCallback((snapshot?: AuctionStateSnapshot | null) => {
    if (snapshot?.serverNow) {
      const serverMs = Date.parse(snapshot.serverNow);
      if (!Number.isNaN(serverMs)) {
        serverClockOffsetMsRef.current = serverMs - Date.now();
      }
    }
  }, []);

  const createBidRequestId = useCallback((): string => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `bid-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }, []);

  // Load Demo franchise from sessionStorage if present
  useEffect(() => {
    if (!isDemo) return;
    try {
      const saved = sessionStorage.getItem('ipl_bidwars_room');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.playerName && typeof parsed.playerName === 'string') {
          setDemoUsername(parsed.playerName);
        }
        if (parsed.selectedFranchiseId) {
          const normalizedFranchise =
            normalizeFranchiseId(parsed.selectedFranchiseId) ?? 'rcb';
          setDemoUserFranchiseId(normalizedFranchise);
          setAuction((prev) =>
            prev
              ? {
                  ...prev,
                  roomCode: parsed.code || normalizedCode,
                  franchises: prev.franchises.map((f) => ({
                    ...f,
                    participantId:
                      f.id === normalizedFranchise ? 'demo-user' : null,
                    managerName:
                      f.id === normalizedFranchise
                        ? parsed.playerName || 'You (Demo)'
                        : null,
                  })),
                }
              : prev
          );
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [isDemo, normalizedCode]);

  // Live / Single-Player mode: Fetch authoritative room & session snapshot from API
  useEffect(() => {
    if (isDemo) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let slowWakeTimer: ReturnType<typeof setTimeout> | null = null;

    async function load(attempt = 0) {
      if (!normalizedCode || normalizedCode.length < 4) {
        setRoomLoadError('Invalid or missing auction room code.');
        setIsLoadingRoom(false);
        return;
      }

      if (attempt === 0) {
        setIsLoadingRoom(true);
        setIsWakingDatabase(false);
        setRoomLoadError(null);
        slowWakeTimer = setTimeout(() => {
          if (!cancelled) {
            setIsWakingDatabase(true);
          }
        }, 1600);
      }

      try {
        if (mode === 'single-player') {
          const spData = await fetchSinglePlayerSessionApi(normalizedCode);
          if (cancelled) return;
          if (
            !spData?.room ||
            !spData?.session ||
            !spData?.auction ||
            !Array.isArray(spData.session.players) ||
            spData.session.players.length === 0
          ) {
            setRoomLoadError(
              'Single-player auction session is incomplete or missing player data. Please start a new solo auction.'
            );
            setIsLoadingRoom(false);
            setIsWakingDatabase(false);
            return;
          }
          setDetectedSinglePlayer(true);
          setRoom(spData.room);
          setCurrentParticipantId(spData.currentParticipantId);
          setSocketToken(null);
          setSessionInitialized(true);
          setSessionPlayers(
            spData.session.players.map(mapSessionPlayerToUiPlayer)
          );
          syncServerClockOffset(spData.auction);
          setAuction(spData.auction);
          setDbReconnectNotice(null);
          setIsLoadingRoom(false);
          setIsWakingDatabase(false);
          return;
        }

        const data = await fetchRoomApi(normalizedCode);
        if (cancelled) return;
        if (isSanitizedRoomPreview(data.room) || data.requiresAuth) {
          router.replace(`/lobby/${data.room.code}`);
          setIsLoadingRoom(false);
          return;
        }
        setRoom(data.room);
        setCurrentParticipantId(data.currentParticipantId);

        if (data.room.gameMode === 'single_player') {
          setDetectedSinglePlayer(true);
          setSocketToken(null);
          const spData = await fetchSinglePlayerSessionApi(normalizedCode);
          if (cancelled) return;
          if (
            !spData?.session ||
            !spData?.auction ||
            !Array.isArray(spData.session.players) ||
            spData.session.players.length === 0
          ) {
            setRoomLoadError(
              'Single-player auction session is incomplete or missing player data. Please start a new solo auction.'
            );
            setIsLoadingRoom(false);
            setIsWakingDatabase(false);
            return;
          }
          setSessionInitialized(true);
          setSessionPlayers(
            spData.session.players.map(mapSessionPlayerToUiPlayer)
          );
          syncServerClockOffset(spData.auction);
          setAuction(spData.auction);
          setDbReconnectNotice(null);
          setIsLoadingRoom(false);
          setIsWakingDatabase(false);
          return;
        }

        setSocketToken(data.socketToken);

        const me = data.currentParticipantId
          ? data.room.participants.find((p) => p.id === data.currentParticipantId)
          : undefined;
        const canEnterAuction = Boolean(
          me &&
            me.selectedFranchise &&
            me.rulesAcknowledged &&
            isRulesVersionCurrent(me.acknowledgedRulesVersion, data.room.rulesVersion) &&
            data.room.status !== 'waiting'
        );

        if (!me) {
          router.replace(`/lobby/${data.room.code}`);
          setIsLoadingRoom(false);
          return;
        }
        if (data.room.status === 'waiting') {
          if (!me.selectedFranchise) {
            router.replace(`/lobby/${data.room.code}?tab=franchises`);
          } else if (
            !me.rulesAcknowledged ||
            !isRulesVersionCurrent(me.acknowledgedRulesVersion, data.room.rulesVersion)
          ) {
            router.replace(`/lobby/${data.room.code}?tab=rules`);
          } else {
            router.replace(`/lobby/${data.room.code}`);
          }
          setIsLoadingRoom(false);
          return;
        }
        if (!canEnterAuction) {
          router.replace(
            `/lobby/${data.room.code}?tab=${me.selectedFranchise ? 'rules' : 'franchises'}`
          );
          setIsLoadingRoom(false);
          return;
        }

        const auctionRes = await fetchAuctionSessionApi(normalizedCode);
        if (cancelled) return;
        if (auctionRes.initialized && auctionRes.session) {
          setSessionInitialized(true);
          setSessionPlayers(
            auctionRes.session.players.map(mapSessionPlayerToUiPlayer)
          );
          setAuction((prev) =>
            prev ?? mapSessionToAuctionStateSnapshot(auctionRes.session!)
          );
        } else {
          setSessionInitialized(false);
        }
        setDbReconnectNotice(null);
        setIsLoadingRoom(false);
        setIsWakingDatabase(false);
      } catch (err) {
        if (cancelled) return;
        if (isTransientApiError(err) && attempt < 2) {
          setIsWakingDatabase(true);
          const delayMs = 1500 * (attempt + 1);
          retryTimer = setTimeout(() => {
            void load(attempt + 1);
          }, delayMs);
          return;
        }
        setRoomLoadError(
          err instanceof Error
            ? err.message
            : `Room #${normalizedCode} could not be loaded.`
        );
        setIsLoadingRoom(false);
        setIsWakingDatabase(false);
      } finally {
        if (slowWakeTimer) {
          clearTimeout(slowWakeTimer);
          slowWakeTimer = null;
        }
      }
    }

    void load(0);
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (slowWakeTimer) clearTimeout(slowWakeTimer);
    };
  }, [isDemo, mode, normalizedCode, router, reloadNonce, syncServerClockOffset]);

  const refreshSocketToken = useCallback(async () => {
    try {
      const data = await fetchSocketTokenApi(normalizedCode);
      setSocketToken(data.socketToken);
      return data.socketToken;
    } catch {
      return null;
    }
  }, [normalizedCode]);

  // Show transient feedback banner
  const showBanner = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => {
      setFeedbackBanner({ type, message });
      setTimeout(() => {
        setFeedbackBanner((prev) => (prev?.message === message ? null : prev));
      }, 3500);
    },
    []
  );

  // Determine user's franchise ID & authoritative rules access
  const currentParticipant = !isDemo
    ? room?.participants.find((p) => p.id === currentParticipantId)
    : undefined;
  const hasAcknowledgedCurrentRules = Boolean(
    currentParticipant &&
      room &&
      currentParticipant.rulesAcknowledged &&
      isRulesVersionCurrent(
        currentParticipant.acknowledgedRulesVersion,
        room.rulesVersion
      )
  );
  const hasValidParticipantAccess =
    isDemo ||
    Boolean(
      room &&
        currentParticipant &&
        currentParticipant.selectedFranchise &&
        hasAcknowledgedCurrentRules &&
        room.status !== 'waiting'
    );
  const userFranchiseId = isDemo
    ? demoUserFranchiseId
    : currentParticipant?.selectedFranchise ?? null;
  const isHost = isDemo ? true : Boolean(currentParticipant?.isHost);

  useEffect(() => {
    if (isDemo || isSinglePlayer || isLoadingRoom || !room) return;
    if (!currentParticipant) {
      router.replace(`/lobby/${room.code}`);
      return;
    }
    if (!currentParticipant.selectedFranchise) {
      router.replace(`/lobby/${room.code}?tab=franchises`);
      return;
    }
    if (!hasAcknowledgedCurrentRules) {
      router.replace(`/lobby/${room.code}?tab=rules`);
      return;
    }
    if (room.status === 'waiting') {
      router.replace(`/lobby/${room.code}`);
    }
  }, [
    isDemo,
    isSinglePlayer,
    isLoadingRoom,
    room,
    currentParticipant,
    hasAcknowledgedCurrentRules,
    router,
  ]);

  // Audio feedback helper when auction state changes
  const handleAuctionAudioEffects = useCallback(
    (next: AuctionStateSnapshot, myFranchiseId: string | null) => {
      const prev = prevStateRef.current;

      if (prev.playerId && prev.playerId !== next.currentPlayerId && next.status === 'ACTIVE') {
        resetCountdownDedupe();
        setOverlayDismissedLotId(null);
        playSound('player-intro');
      }

      if (next.currentBid !== null && next.currentBid !== prev.bid) {
        stopCountdown();
        resetCountdownDedupe();
        const isSameLot = prev.playerId === next.currentPlayerId;
        const wasOutbid =
          Boolean(myFranchiseId) &&
          isSameLot &&
          prev.leadingId === myFranchiseId &&
          next.leadingFranchiseId !== myFranchiseId;
        const crossedMegaMilestone =
          (prev.bid === null && next.currentBid >= 10) ||
          (prev.bid !== null &&
            isSameLot &&
            ((prev.bid < 10 && next.currentBid >= 10) ||
              (prev.bid < 15 && next.currentBid >= 15) ||
              (prev.bid < 20 && next.currentBid >= 20)));

        if (wasOutbid) {
          playSound('outbid-alert');
          if (crossedMegaMilestone) {
            if (staggeredAudioTimerRef.current) {
              clearTimeout(staggeredAudioTimerRef.current);
            }
            staggeredAudioTimerRef.current = setTimeout(() => {
              playSound('mega-bid', { volumeMultiplier: 0.85 });
            }, 220);
          }
        } else if (crossedMegaMilestone) {
          playSound('mega-bid');
        } else if (next.leadingFranchiseId === myFranchiseId) {
          playSound('bid-placed');
        } else {
          playSound('higher-bid');
        }
      }

      if (prev.status !== next.status) {
        if (staggeredAudioTimerRef.current) {
          clearTimeout(staggeredAudioTimerRef.current);
          staggeredAudioTimerRef.current = null;
        }
        if (next.status === 'SOLD') {
          stopCountdown();
          playSound('gavel-slam');
          staggeredAudioTimerRef.current = setTimeout(() => {
            playSound('player-sold');
          }, 140);
        } else if (next.status === 'UNSOLD') {
          stopCountdown();
          playSound('gavel-slam');
          staggeredAudioTimerRef.current = setTimeout(() => {
            playSound('player-unsold');
          }, 130);
        } else if (next.status === 'PAUSED') {
          stopCountdown();
          playSound('pause-chime');
        } else if (prev.status === 'PAUSED' && next.status === 'ACTIVE') {
          resetCountdownDedupe();
          playSound('resume-chime');
        } else if (next.status === 'SET_COMPLETED') {
          stopCountdown();
          playSound('set-completed');
        } else if (next.status === 'COMPLETED') {
          stopCountdown();
          playSound('victory');
        }
      }

      prevStateRef.current = {
        playerId: next.currentPlayerId,
        bid: next.currentBid,
        leadingId: next.leadingFranchiseId,
        status: next.status,
      };
    },
    [playSound, resetCountdownDedupe, stopCountdown]
  );

  const handleServerAuctionState = useCallback(
    (nextAuction: AuctionStateSnapshot) => {
      syncServerClockOffset(nextAuction);
      setDbReconnectNotice(null);
      setPendingUserBid(null);
      if (nextAuction.status === 'ACTIVE' && nextAuction.remainingSeconds > 0) {
        singlePlayerResolvingRef.current = null;
      }
      let accepted = true;
      setAuction((prev) => {
        if (
          prev &&
          prev.roomId === nextAuction.roomId &&
          typeof prev.stateVersion === 'number' &&
          typeof nextAuction.stateVersion === 'number' &&
          nextAuction.stateVersion < prev.stateVersion
        ) {
          accepted = false;
          return prev;
        }
        return nextAuction;
      });
      if (accepted) {
        handleAuctionAudioEffects(nextAuction, userFranchiseId);
      }
    },
    [handleAuctionAudioEffects, syncServerClockOffset, userFranchiseId]
  );

  const applyCompactBidDelta = useCallback(
    (delta: CompactBidDelta) => {
      if (delta.serverNow) {
        const serverMs = Date.parse(delta.serverNow);
        if (!Number.isNaN(serverMs)) {
          serverClockOffsetMsRef.current = serverMs - Date.now();
        }
      }
      setDbReconnectNotice(null);
      setPendingUserBid(null);
      singlePlayerResolvingRef.current = null;

      let mergedSnapshot: AuctionStateSnapshot | null = null;
      setAuction((prev) => {
        if (!prev || prev.roomId !== delta.roomId) return prev;
        if (
          typeof prev.stateVersion === 'number' &&
          delta.stateVersion < prev.stateVersion
        ) {
          return prev;
        }
        const hasActivity = prev.activity.some(
          (a) => a.id === delta.activityItem.id
        );
        const nextActivity = hasActivity
          ? prev.activity
          : [delta.activityItem, ...prev.activity].slice(0, 60);

        const nextSnapshot: AuctionStateSnapshot = {
          ...prev,
          status: delta.status,
          currentPlayerId: delta.currentPlayerId,
          currentPlayerIndex: delta.currentPlayerIndex,
          currentBid: delta.currentBid,
          previousBid: delta.previousBid,
          leadingFranchiseId: delta.leadingFranchiseId,
          leadingParticipantId: delta.leadingParticipantId,
          bidIncrement: delta.bidIncrement,
          nextValidBid: delta.nextValidBid,
          timerDuration: delta.timerDuration,
          timerExpiresAt: delta.timerExpiresAt,
          remainingSeconds: delta.remainingSeconds,
          hammerStage: delta.hammerStage,
          nextAiActionAt: delta.nextAiActionAt,
          aiPendingFranchiseId: delta.aiPendingFranchiseId,
          passedFranchiseIds: delta.passedFranchiseIds,
          stateVersion: delta.stateVersion,
          serverNow: delta.serverNow,
          updatedAt: delta.updatedAt,
          activity: nextActivity,
        };
        mergedSnapshot = nextSnapshot;
        return nextSnapshot;
      });

      if (mergedSnapshot) {
        handleAuctionAudioEffects(mergedSnapshot, userFranchiseId);
      }
    },
    [handleAuctionAudioEffects, userFranchiseId]
  );

  const recoverSessionFromServer = useCallback(async (): Promise<boolean> => {
    if (isDemo || !normalizedCode || normalizedCode.length < 4) return false;
    if (recoveringSessionRef.current) {
      return recoveringSessionRef.current;
    }

    const promise = (async () => {
      try {
        if (isSinglePlayer) {
          const latest = await fetchSinglePlayerSessionApi(normalizedCode);
          if (latest?.room && latest?.session && latest?.auction) {
            setRoom(latest.room);
            setSessionPlayers(
              latest.session.players.map(mapSessionPlayerToUiPlayer)
            );
            handleServerAuctionState(latest.auction);
            return true;
          }
          return false;
        }

        const auctionRes = await fetchAuctionSessionApi(normalizedCode);
        if (auctionRes.initialized && auctionRes.session) {
          setSessionPlayers(
            auctionRes.session.players.map(mapSessionPlayerToUiPlayer)
          );
          handleServerAuctionState(
            mapSessionToAuctionStateSnapshot(auctionRes.session)
          );
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        recoveringSessionRef.current = null;
      }
    })();

    recoveringSessionRef.current = promise;
    return promise;
  }, [isDemo, isSinglePlayer, normalizedCode, handleServerAuctionState]);

  useEffect(() => {
    if (isDemo) return;
    const handleOnline = () => {
      if (roomLoadError) {
        setReloadNonce((n) => n + 1);
      } else if (dbReconnectNotice) {
        void recoverSessionFromServer();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isDemo, roomLoadError, dbReconnectNotice, recoverSessionFromServer]);

  const handleServerTimerTick = useCallback(
    (tick: AuctionTimerPayload) => {
      setAuction((prev) => {
        if (!prev || prev.roomId !== tick.roomId) return prev;
        return {
          ...prev,
          remainingSeconds: tick.remainingSeconds,
          hammerStage: tick.hammerStage,
          status: tick.status,
        };
      });

      if (tick.status === 'ACTIVE' && tick.remainingSeconds > 0) {
        const lotKey = prevStateRef.current.playerId ?? tick.roomId;
        playCountdownTickForSecond(tick.remainingSeconds, lotKey);
      }
    },
    [playCountdownTickForSecond]
  );

  const handleParticipantEvent = useCallback(
    (
      type: 'joined' | 'left' | 'reconnected' | 'disconnected',
      payload: { room: PublicRoomSnapshot; participantId?: string }
    ) => {
      const actor = payload.room.participants.find(
        (p) => p.id === payload.participantId
      );
      if (!actor || actor.id === currentParticipantId) return;

      const label =
        type === 'joined'
          ? `${actor.displayName} joined the auction`
          : type === 'reconnected'
          ? `${actor.displayName} reconnected`
          : type === 'disconnected'
          ? `${actor.displayName} disconnected`
          : `${actor.displayName} left the room`;
      setPresenceToast(label);
      setTimeout(() => {
        setPresenceToast((prev) => (prev === label ? null : prev));
      }, 3500);
    },
    [currentParticipantId]
  );

  const {
    connectionStatus,
    emitAuctionSync,
    emitPlaceBid,
    emitPassLot,
    emitNextPlayer,
    emitEnterSet,
    emitReauction,
    emitStartPoolIntro,
    emitCompletePoolIntro,
    emitPauseAuction,
    emitResumeAuction,
  } = useRoomSocket({
    roomCode: normalizedCode,
    currentParticipantId: isDemo || isSinglePlayer ? null : currentParticipantId,
    socketToken: isDemo || isSinglePlayer ? null : socketToken,
    onRoomSnapshot: useCallback((snapshot: PublicRoomSnapshot) => {
      setRoom(snapshot);
    }, []),
    onServerError: useCallback(
      (msg: string) => {
        playSound('error');
        showBanner('error', msg);
      },
      [playSound, showBanner]
    ),
    onAuctionState: handleServerAuctionState,
    onAuctionTimer: handleServerTimerTick,
    onParticipantEvent: handleParticipantEvent,
    refreshSocketToken,
  });

  // Trigger initial auction sync when live socket connects
  useEffect(() => {
    if (
      !isDemo &&
      !isSinglePlayer &&
      hasValidParticipantAccess &&
      connectionStatus === 'connected'
    ) {
      emitAuctionSync();
    }
  }, [
    isDemo,
    isSinglePlayer,
    hasValidParticipantAccess,
    connectionStatus,
    emitAuctionSync,
  ]);

  // Recover session from server on socket reconnect (not just browser online event)
  // This ensures fresh authoritative state after disconnection
  useEffect(() => {
    if (
      !isDemo &&
      !isSinglePlayer &&
      hasValidParticipantAccess &&
      prevConnectionStatusRef.current === 'reconnecting' &&
      connectionStatus === 'connected'
    ) {
      // Small delay to let socket:roomSync complete first
      setTimeout(() => {
        void recoverSessionFromServer();
      }, 300);
    }
    prevConnectionStatusRef.current = connectionStatus;
  }, [
    isDemo,
    isSinglePlayer,
    hasValidParticipantAccess,
    connectionStatus,
    recoverSessionFromServer,
  ]);

  // Cleanup countdown audio on unmount (never auto-play audio before user interaction)
  useEffect(() => {
    return () => {
      stopCountdown();
    };
  }, [stopCountdown]);

  useEffect(() => {
    if (auction?.introPhase !== 'briefing') {
      introStartInFlightRef.current = false;
      setIsStartingPoolIntro(false);
    }
    if (auction?.introPhase !== 'countdown') {
      introCompleteInFlightRef.current = false;
    }
  }, [auction?.introPhase]);

  const isPoolIntroActive = Boolean(
    auction?.introPhase && auction.introPhase !== 'none'
  );

  // =====================================================
  // MULTIPLAYER HTTP LIVE SYNC (VERCEL / NO-SOCKET FALLBACK)
  // =====================================================
  const isMultiplayerHttpSyncActive =
    !isDemo &&
    !isSinglePlayer &&
    hasValidParticipantAccess &&
    sessionInitialized &&
    connectionStatus !== 'connected';

  useEffect(() => {
    if (!isMultiplayerHttpSyncActive) return;
    let cancelled = false;
    let inFlight = false;

    const poll = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const res = await fetchAuctionSessionApi(normalizedCode);
        if (cancelled || !res.initialized || !res.session) return;
        const nextSnapshot = mapSessionToAuctionStateSnapshot(res.session);
        if (
          nextSnapshot.status !== 'ACTIVE' ||
          nextSnapshot.currentPlayerId !== prevStateRef.current.playerId ||
          res.session.players.length !== sessionPlayers.length
        ) {
          setSessionPlayers(res.session.players.map(mapSessionPlayerToUiPlayer));
        }
        handleServerAuctionState(nextSnapshot);
      } catch {
        // Ignore transient polling errors; next tick will retry
      } finally {
        inFlight = false;
      }
    };

    const interval = setInterval(() => {
      void poll();
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [
    isMultiplayerHttpSyncActive,
    normalizedCode,
    sessionPlayers.length,
    handleServerAuctionState,
  ]);

  const isMultiplayerHttpTimerActive =
    isMultiplayerHttpSyncActive &&
    !isPoolIntroActive &&
    auction?.status === 'ACTIVE';

  useEffect(() => {
    if (!isMultiplayerHttpTimerActive || !auction?.currentPlayerId) return;

    const timer = setInterval(() => {
      setAuction((prev) => {
        if (!prev || prev.status !== 'ACTIVE' || prev.remainingSeconds <= 0) {
          return prev;
        }
        const expiresAtMs = prev.timerExpiresAt
          ? Date.parse(prev.timerExpiresAt)
          : NaN;
        const nextSec = !Number.isNaN(expiresAtMs)
          ? Math.max(
              0,
              Math.ceil(
                (expiresAtMs - (Date.now() + serverClockOffsetMsRef.current)) /
                  1000
              )
            )
          : Math.max(0, prev.remainingSeconds - 1);

        if (nextSec === prev.remainingSeconds) {
          return prev;
        }

        const urgentThreshold = Math.min(
          5,
          Math.max(4, Math.floor(prev.timerDuration * 0.5))
        );
        const hammerStage: 0 | 1 | 2 =
          nextSec <= 3 ? 2 : nextSec <= urgentThreshold ? 1 : 0;

        return {
          ...prev,
          remainingSeconds: nextSec,
          hammerStage,
        };
      });
    }, 250);

    return () => clearInterval(timer);
  }, [isMultiplayerHttpTimerActive, auction?.currentPlayerId]);

  useEffect(() => {
    if (!isMultiplayerHttpTimerActive || !auction?.currentPlayerId) return;

    if (auction.remainingSeconds > 0) {
      playCountdownTickForSecond(
        auction.remainingSeconds,
        `${auction.currentPlayerId}:${auction.currentPlayerIndex}`
      );
      return;
    }

    const activeLotKey = `${auction.currentPlayerId}:${auction.currentPlayerIndex}:${auction.stateVersion ?? 0}`;
    if (singlePlayerResolvingRef.current === activeLotKey) return;
    singlePlayerResolvingRef.current = activeLotKey;
    stopCountdown();

    let cancelled = false;
    void resolveRoomLotApi(normalizedCode)
      .then((res) => {
        if (cancelled) return;
        setDbReconnectNotice(null);
        setSessionPlayers(res.session.players.map(mapSessionPlayerToUiPlayer));
        handleServerAuctionState(res.auction);
      })
      .catch((err) => {
        if (cancelled) return;
        singlePlayerResolvingRef.current = null;
        const errCode = (err as { code?: string } | null)?.code;
        if (errCode === 'TIMER_ACTIVE') {
          void recoverSessionFromServer();
          return;
        }
        if (isTransientApiError(err)) {
          setDbReconnectNotice(
            'Database temporarily unreachable. Syncing latest auction state...'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isMultiplayerHttpTimerActive,
    auction?.currentPlayerId,
    auction?.currentPlayerIndex,
    auction?.stateVersion,
    auction?.remainingSeconds,
    normalizedCode,
    playCountdownTickForSecond,
    stopCountdown,
    handleServerAuctionState,
    recoverSessionFromServer,
  ]);

  // =====================================================
  // SINGLE-PLAYER PERSISTENT TIMER LOOP
  // =====================================================
  const isSinglePlayerTimerActive =
    isSinglePlayer &&
    hasValidParticipantAccess &&
    sessionInitialized &&
    !isPoolIntroActive &&
    auction?.status === 'ACTIVE';

  useEffect(() => {
    if (!isSinglePlayerTimerActive || !auction?.currentPlayerId) return;

    const timer = setInterval(() => {
      setAuction((prev) => {
        if (!prev || prev.status !== 'ACTIVE' || prev.remainingSeconds <= 0) {
          return prev;
        }
        const expiresAtMs = prev.timerExpiresAt
          ? Date.parse(prev.timerExpiresAt)
          : NaN;
        const nextSec = !Number.isNaN(expiresAtMs)
          ? Math.max(
              0,
              Math.ceil(
                (expiresAtMs - (Date.now() + serverClockOffsetMsRef.current)) /
                  1000
              )
            )
          : Math.max(0, prev.remainingSeconds - 1);

        if (nextSec === prev.remainingSeconds) {
          return prev;
        }

        const urgentThreshold = Math.min(
          5,
          Math.max(4, Math.floor(prev.timerDuration * 0.5))
        );
        const hammerStage: 0 | 1 | 2 =
          nextSec <= 3 ? 2 : nextSec <= urgentThreshold ? 1 : 0;

        return {
          ...prev,
          remainingSeconds: nextSec,
          hammerStage,
        };
      });
    }, 250);

    return () => clearInterval(timer);
  }, [isSinglePlayerTimerActive, auction?.currentPlayerId]);

  useEffect(() => {
    if (!isSinglePlayerTimerActive || !auction?.currentPlayerId) return;

    if (auction.remainingSeconds > 0) {
      playCountdownTickForSecond(
        auction.remainingSeconds,
        `${auction.currentPlayerId}:${auction.currentPlayerIndex}`
      );
      return;
    }

    const activeLotKey = `${auction.currentPlayerId}:${auction.currentPlayerIndex}:${auction.stateVersion ?? 0}`;
    if (singlePlayerResolvingRef.current === activeLotKey) return;
    singlePlayerResolvingRef.current = activeLotKey;
    stopCountdown();

    let cancelled = false;
    let resolveRetryTimer: ReturnType<typeof setTimeout> | null = null;

    const attemptResolve = (attempt = 0) => {
      if (cancelled) return;
      void singlePlayerResolveLotApi(normalizedCode)
        .then((res) => {
          if (cancelled) return;
          setDbReconnectNotice(null);
          setSessionPlayers(res.session.players.map(mapSessionPlayerToUiPlayer));
          handleServerAuctionState(res.auction);
        })
        .catch((err) => {
          if (cancelled) return;
          if (isTransientApiError(err) && attempt < 3) {
            setDbReconnectNotice(
              'Database is waking/reconnecting to finalize this lot — retrying automatically...'
            );
            const delayMs = 1000 * Math.pow(2, attempt);
            resolveRetryTimer = setTimeout(() => attemptResolve(attempt + 1), delayMs);
            return;
          }
          singlePlayerResolvingRef.current = null;
          playSound('error');
          if (isTransientApiError(err)) {
            setDbReconnectNotice(
              'Database temporarily unreachable. Your auction is saved — click Sync State to recover.'
            );
          } else {
            showBanner(
              'error',
              err instanceof Error ? err.message : 'Unable to resolve lot.'
            );
          }
        });
    };

    attemptResolve(0);
    return () => {
      cancelled = true;
      if (resolveRetryTimer) clearTimeout(resolveRetryTimer);
    };
  }, [
    isSinglePlayerTimerActive,
    auction?.currentPlayerId,
    auction?.currentPlayerIndex,
    auction?.stateVersion,
    auction?.remainingSeconds,
    normalizedCode,
    playSound,
    playCountdownTickForSecond,
    stopCountdown,
    handleServerAuctionState,
    showBanner,
  ]);

  // =====================================================
  // SERVER-SCHEDULED AI TURN TRIGGER (SOLO & HYBRID MULTIPLAYER)
  // =====================================================
  const hasAiFranchises = Boolean(
    auction?.franchises.some((f) => f.isAi && f.participantStatus === 'active')
  );
  const inFlightAiVersionRef = useRef<number | null>(null);
  const aiPendingTimeMs = auction?.nextAiActionAt
    ? Date.parse(auction.nextAiActionAt)
    : NaN;
  const shouldScheduleAiTick =
    (isSinglePlayer || hasAiFranchises) &&
    hasValidParticipantAccess &&
    sessionInitialized &&
    !isPoolIntroActive &&
    !pendingUserBid &&
    auction?.status === 'ACTIVE' &&
    auction.remainingSeconds > 0 &&
    Boolean(auction?.nextAiActionAt) &&
    !Number.isNaN(aiPendingTimeMs);

  useEffect(() => {
    if (!shouldScheduleAiTick || !auction?.stateVersion) return;

    const targetVersion = auction.stateVersion;
    const serverNowEstimateMs = Date.now() + serverClockOffsetMsRef.current;
    // Host (or solo) fires right after nextAiActionAt (+40ms); non-host multiplayer clients
    // stagger slightly (+260-360ms) so one request drives first while guests fail over if host lags.
    const leadBufferMs = isSinglePlayer || isHost ? 40 : 280;
    const delayMs = Math.max(leadBufferMs, aiPendingTimeMs - serverNowEstimateMs + leadBufferMs);
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerTick = (earlyCount = 0, transientErrCount = 0) => {
      if (cancelled || inFlightAiVersionRef.current === targetVersion) return;
      inFlightAiVersionRef.current = targetVersion;

      const tickPromise = isSinglePlayer
        ? singlePlayerAiTickApi(normalizedCode, targetVersion)
        : triggerRoomAiTickApi(normalizedCode, targetVersion);

      void tickPromise
        .then((res) => {
          if (cancelled) return;
          setDbReconnectNotice(null);
          const serverNowStr = res.serverNow ?? res.auction?.serverNow;
          if (serverNowStr) {
            const serverMs = Date.parse(serverNowStr);
            if (!Number.isNaN(serverMs)) {
              serverClockOffsetMsRef.current = serverMs - Date.now();
            }
          }
          if (res.reason === 'TOO_EARLY' && earlyCount < 4) {
            inFlightAiVersionRef.current = null;
            const nextAtStr = res.nextAiActionAt ?? res.auction?.nextAiActionAt;
            const nextAtMs = nextAtStr ? Date.parse(nextAtStr) : NaN;
            const syncedNowMs = Date.now() + serverClockOffsetMsRef.current;
            const waitMs = !Number.isNaN(nextAtMs)
              ? Math.min(10_000, Math.max(300, nextAtMs - syncedNowMs + 120))
              : 450;
            retryTimer = setTimeout(
              () => triggerTick(earlyCount + 1, transientErrCount),
              waitMs
            );
            return;
          }
          const stateChanged =
            res.acted ||
            res.reason === 'STALE_STATE' ||
            res.reason === 'LOT_RESOLVED' ||
            res.reason === 'NO_PENDING_AI' ||
            res.reason === 'NOT_ACTIVE';
          if (stateChanged && res.session && res.auction) {
            const shouldRefreshCatalog =
              res.auction.status !== 'ACTIVE' ||
              res.auction.currentPlayerId !== prevStateRef.current.playerId;
            if (shouldRefreshCatalog) {
              setSessionPlayers(
                res.session.players.map(mapSessionPlayerToUiPlayer)
              );
            }
            handleServerAuctionState(res.auction);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          if (isTransientApiError(err) && transientErrCount < 3) {
            inFlightAiVersionRef.current = null;
            setDbReconnectNotice(
              'Database is waking/reconnecting — your auction is saved and will resume shortly...'
            );
            const backoffMs =
              1000 * Math.pow(2, transientErrCount) +
              Math.floor(Math.random() * 350);
            retryTimer = setTimeout(
              () => triggerTick(earlyCount, transientErrCount + 1),
              backoffMs
            );
            return;
          }
          if (isTransientApiError(err)) {
            setDbReconnectNotice(
              'Connection interrupted while waiting for database. Your auction state is safely saved — click Sync State to continue.'
            );
            return;
          }
          showBanner(
            'error',
            err instanceof Error
              ? err.message
              : 'Unable to process AI rival turn. Use Drop Hammer or refresh.'
          );
        })
        .finally(() => {
          if (inFlightAiVersionRef.current === targetVersion) {
            inFlightAiVersionRef.current = null;
          }
        });
    };

    const timeout = setTimeout(() => triggerTick(0, 0), delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [
    shouldScheduleAiTick,
    isSinglePlayer,
    isHost,
    auction?.stateVersion,
    aiPendingTimeMs,
    normalizedCode,
    handleServerAuctionState,
    showBanner,
  ]);

  // =====================================================
  // DEMO MODE LOCAL TIMER LOOP
  // =====================================================
  const isDemoTimerActive =
    isDemo &&
    demoGateCompleted &&
    !isPoolIntroActive &&
    auction?.status === 'ACTIVE';
  useEffect(() => {
    if (!isDemoTimerActive) return;

    const timer = setInterval(() => {
      setAuction((prev) => {
        if (!prev || prev.status !== 'ACTIVE') return prev;
        const nextSec = Math.max(0, prev.remainingSeconds - 1);

        if (nextSec > 3) {
          playSound('countdown-tick');
        } else if (nextSec > 0) {
          playSound('countdown-urgent');
        }

        if (nextSec === 0) {
          stopCountdown();
          const player =
            sessionPlayers.find((p) => p.id === prev.currentPlayerId) ??
            sessionPlayers[prev.currentPlayerIndex];
          const updatedPlayers = prev.players.map((ps, idx) =>
            idx === prev.currentPlayerIndex
              ? {
                  ...ps,
                  status: (prev.leadingFranchiseId ? 'SOLD' : 'UNSOLD') as Player['status'],
                  soldPrice: prev.leadingFranchiseId ? prev.currentBid ?? undefined : undefined,
                  soldToFranchiseId: prev.leadingFranchiseId ?? undefined,
                }
              : ps
          );

          if (prev.leadingFranchiseId && prev.currentBid !== null) {
            playSound('player-sold');
            const winner = prev.franchises.find(
              (f) => f.id === prev.leadingFranchiseId
            );
            const finalPrice = prev.currentBid;
            const updatedFranchises = prev.franchises.map((f) =>
              f.id === prev.leadingFranchiseId
                ? {
                    ...f,
                    purse: Number(Math.max(0, f.purse - finalPrice).toFixed(2)),
                    spent: Number((f.spent + finalPrice).toFixed(2)),
                    slotsFilled: f.slotsFilled + 1,
                    overseasFilled: player.isOverseas
                      ? f.overseasFilled + 1
                      : f.overseasFilled,
                    purchasedPlayers: [
                      ...f.purchasedPlayers,
                      { playerId: player.id, price: finalPrice },
                    ],
                  }
                : f
            );
            const evt: AuctionActivityItem = {
              id: `demo-sold-${Date.now()}`,
              timestamp: formatTimeNow(),
              type: 'SOLD',
              playerId: player.id,
              playerName: player.name,
              franchiseId: winner?.id,
              actorName: winner?.shortName,
              amount: finalPrice,
              message: `SOLD! ${player.name} acquired by ${winner?.name ?? 'Winner'} for ${formatCrores(
                finalPrice
              )}.`,
            };
            return {
              ...prev,
              status: 'SOLD',
              remainingSeconds: 0,
              hammerStage: 3,
              franchises: updatedFranchises,
              players: updatedPlayers,
              activity: [evt, ...prev.activity],
              lastOutcome: {
                type: 'SOLD',
                playerId: player.id,
                price: finalPrice,
                franchiseId: winner?.id,
              },
            };
          } else {
            playSound('player-unsold');
            const isCapped = player.cappedStatus !== 'Uncapped';
            const nextSetO =
              isCapped &&
              player.setCode !== 'O' &&
              !prev.setOUnSoldLog.some((e) => e.playerId === player.id)
                ? [
                    {
                      playerId: player.id,
                      playerCode: player.playerCode ?? player.id,
                      playerName: player.name,
                      originalSet: player.setCode ?? 'A',
                      nationality: player.nationality,
                      primaryRole: player.role,
                      playerStatus: player.cappedStatus ?? 'Capped',
                      basePrice: player.basePrice,
                      basePriceInr:
                        player.basePriceInr ??
                        croresToLakhs(player.basePrice) * 100_000,
                      auctionRemarks: `Marked Unsold at ${formatCrores(player.basePrice)}.`,
                      createdAt: new Date().toISOString(),
                    },
                    ...prev.setOUnSoldLog,
                  ]
                : prev.setOUnSoldLog;
            const evt: AuctionActivityItem = {
              id: `demo-unsold-${Date.now()}`,
              timestamp: formatTimeNow(),
              type: 'UNSOLD',
              playerId: player.id,
              playerName: player.name,
              amount: 0,
              message: isCapped
                ? `UNSOLD: ${player.name} received no bids. Recorded in Set O.`
                : `UNSOLD: ${player.name} received no bids (Uncapped — excluded from Set O).`,
            };
            return {
              ...prev,
              status: 'UNSOLD',
              remainingSeconds: 0,
              hammerStage: 0,
              players: updatedPlayers,
              setOUnSoldLog: nextSetO,
              activity: [evt, ...prev.activity],
              lastOutcome: { type: 'UNSOLD', playerId: player.id, price: 0 },
            };
          }
        }

        const hammerStage: 0 | 1 | 2 =
          nextSec <= 3 ? 2 : nextSec <= 5 ? 1 : 0;

        return {
          ...prev,
          remainingSeconds: nextSec,
          hammerStage,
        };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isDemoTimerActive, playSound, stopCountdown, sessionPlayers]);

  // =====================================================
  // ACTION HANDLERS (SERVER-AUTHORITATIVE IN LIVE & SINGLE-PLAYER)
  // =====================================================
  const handlePlaceBid = async () => {
    if (!auction || auction.status !== 'ACTIVE') return;

    const myFranchise = userFranchiseId
      ? auction.franchises.find((f) => f.id === userFranchiseId)
      : undefined;
    const expectedAmount = auction.nextValidBid;
    const currentLotPlayer =
      sessionPlayers.find((p) => p.id === auction.currentPlayerId) ??
      sessionPlayers[auction.currentPlayerIndex];
    const basePrice = currentLotPlayer?.basePrice ?? expectedAmount;

    if (isSinglePlayer) {
      if (bidInFlightRef.current || !userFranchiseId) return;
      if (myFranchise && myFranchise.purse < expectedAmount) {
        playSound('insufficient-purse');
        showBanner(
          'error',
          `Insufficient purse for ${formatCrores(expectedAmount)}.`
        );
        return;
      }

      const lotKey = `${auction.currentPlayerId}:${auction.currentPlayerIndex}`;
      bidInFlightRef.current = true;
      setIsSubmitting(true);
      setPendingUserBid({
        lotKey,
        expectedAmount,
        franchiseId: userFranchiseId,
        nextValidBid: calculateNextValidBid(expectedAmount, basePrice),
        bidIncrement: getNextBidIncrement(expectedAmount),
        previousBid: auction.currentBid,
        previousLeadingFranchiseId: auction.leadingFranchiseId,
      });
      playSound('button-click');

      const existingPending = pendingBidRequestRef.current;
      const requestId =
        existingPending &&
        existingPending.lotKey === lotKey &&
        existingPending.expectedAmount === expectedAmount
          ? existingPending.requestId
          : createBidRequestId();
      pendingBidRequestRef.current = { lotKey, expectedAmount, requestId };

      try {
        const res = await singlePlayerBidApi(
          normalizedCode,
          expectedAmount,
          requestId,
          { compact: true }
        );
        pendingBidRequestRef.current = null;

        if ('compact' in res && res.compact === true) {
          applyCompactBidDelta(res.delta);
          showBanner(
            'success',
            `Bid accepted! Leading at ${formatCrores(res.delta.currentBid)}`
          );
        } else {
          const fullRes = res;
          if (!('auction' in fullRes)) return;
          if (
            fullRes.auction.status !== 'ACTIVE' ||
            fullRes.auction.currentPlayerId !== auction.currentPlayerId ||
            sessionPlayers.length !== fullRes.session.players.length
          ) {
            setSessionPlayers(
              fullRes.session.players.map(mapSessionPlayerToUiPlayer)
            );
          }
          handleServerAuctionState(fullRes.auction);
          showBanner(
            'success',
            `Bid accepted! Leading at ${formatCrores(fullRes.auction.currentBid ?? expectedAmount)}`
          );
        }
      } catch (err) {
        setPendingUserBid(null);
        const msg = err instanceof Error ? err.message : 'Unable to place bid.';
        const errCode = (err as { code?: string } | null)?.code;
        if (isTransientApiError(err)) {
          setDbReconnectNotice(
            'Database reconnecting — verifying your latest persisted auction state...'
          );
          const recovered = await recoverSessionFromServer();
          if (recovered) {
            showBanner(
              'info',
              'Reconnected to auction database. Check current bid before bidding again.'
            );
          } else {
            showBanner(
              'info',
              'Database is waking up — your auction is saved. Please retry in a moment.'
            );
          }
          return;
        }

        pendingBidRequestRef.current = null;
        if (
          errCode === 'STALE_BID' ||
          errCode === 'TIMER_EXPIRED' ||
          errCode === 'ALREADY_LEADING' ||
          msg.toLowerCase().includes('bid updated')
        ) {
          void recoverSessionFromServer();
        }
        playSound(
          msg.toLowerCase().includes('insufficient purse')
            ? 'insufficient-purse'
            : 'error'
        );
        showBanner('error', msg);
      } finally {
        bidInFlightRef.current = false;
        setIsSubmitting(false);
      }
      return;
    }

    if (!isDemo) {
      if (bidInFlightRef.current || !userFranchiseId) return;
      if (myFranchise && myFranchise.purse < expectedAmount) {
        playSound('insufficient-purse');
        showBanner(
          'error',
          `Insufficient purse for ${formatCrores(expectedAmount)}.`
        );
        return;
      }

      const lotKey = `${auction.currentPlayerId}:${auction.currentPlayerIndex}`;
      bidInFlightRef.current = true;
      setIsSubmitting(true);
      setPendingUserBid({
        lotKey,
        expectedAmount,
        franchiseId: userFranchiseId,
        nextValidBid: calculateNextValidBid(expectedAmount, basePrice),
        bidIncrement: getNextBidIncrement(expectedAmount),
        previousBid: auction.currentBid,
        previousLeadingFranchiseId: auction.leadingFranchiseId,
      });
      playSound('button-click');

      try {
        const res = await emitPlaceBid(expectedAmount);
        setPendingUserBid(null);
        if (!res) {
          try {
            const restRes = await placeRoomBidApi(
              normalizedCode,
              expectedAmount,
              createBidRequestId()
            );
            if (
              restRes.auction.status !== 'ACTIVE' ||
              restRes.auction.currentPlayerId !== auction.currentPlayerId ||
              sessionPlayers.length !== restRes.session.players.length
            ) {
              setSessionPlayers(
                restRes.session.players.map(mapSessionPlayerToUiPlayer)
              );
            }
            handleServerAuctionState(restRes.auction);
            showBanner(
              'success',
              `Bid accepted! Leading at ${formatCrores(restRes.auction.currentBid ?? expectedAmount)}`
            );
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : 'Unable to place bid.';
            const errCode = (err as { code?: string } | null)?.code;
            if (
              errCode === 'STALE_BID' ||
              errCode === 'TIMER_EXPIRED' ||
              errCode === 'ALREADY_LEADING' ||
              msg.toLowerCase().includes('bid updated')
            ) {
              void recoverSessionFromServer();
            }
            playSound(
              errCode === 'INSUFFICIENT_PURSE' ||
                msg.toLowerCase().includes('insufficient purse')
                ? 'insufficient-purse'
                : 'error'
            );
            showBanner('error', msg);
          }
        } else if (!res.ok) {
          playSound(
            res.code === 'INSUFFICIENT_PURSE' ? 'insufficient-purse' : 'error'
          );
          showBanner('error', res.error);
        } else {
          showBanner(
            'success',
            `Bid accepted! Leading at ${formatCrores(res.auction.currentBid ?? expectedAmount)}`
          );
        }
      } finally {
        setPendingUserBid(null);
        bidInFlightRef.current = false;
        setIsSubmitting(false);
      }
      return;
    }

    // Demo Mode bid handler
    if (!myFranchise || auction.status !== 'ACTIVE') return;
    if (myFranchise.purse < auction.nextValidBid) {
      playSound('insufficient-purse');
      showBanner('error', `Insufficient purse for ${formatCrores(auction.nextValidBid)}.`);
      return;
    }

    stopCountdown();
    playSound('bid-placed');
    const bidAmt = auction.nextValidBid;
    const prevBid = auction.currentBid;
    const player =
      sessionPlayers.find((p) => p.id === auction.currentPlayerId) ??
      sessionPlayers[auction.currentPlayerIndex];

    setAuction((prev) => {
      if (!prev) return prev;
      const evt: AuctionActivityItem = {
        id: `demo-bid-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'BID',
        playerId: player.id,
        playerName: player.name,
        franchiseId: myFranchise.id,
        actorName: myFranchise.shortName,
        previousAmount: prevBid,
        amount: bidAmt,
        message:
          prevBid === null
            ? `${myFranchise.shortName} opened bidding at ${formatCrores(bidAmt)}`
            : `${myFranchise.shortName} bid ${formatCrores(bidAmt)}`,
      };
      return {
        ...prev,
        previousBid: prevBid,
        currentBid: bidAmt,
        leadingFranchiseId: myFranchise.id,
        bidIncrement: getNextBidIncrement(bidAmt),
        nextValidBid: calculateNextValidBid(bidAmt, player.basePrice),
        remainingSeconds: prev.timerDuration,
        hammerStage: 0,
        activity: [evt, ...prev.activity],
      };
    });
    showBanner('success', `Bid accepted! Leading at ${formatCrores(bidAmt)}`);
  };

  const handlePass = async () => {
    if (!auction) return;

    if (isSinglePlayer) {
      setIsSubmitting(true);
      try {
        const res = await singlePlayerPassApi(normalizedCode);
        if (
          res.auction.status !== 'ACTIVE' ||
          res.auction.currentPlayerId !== auction.currentPlayerId ||
          sessionPlayers.length !== res.session.players.length
        ) {
          setSessionPlayers(res.session.players.map(mapSessionPlayerToUiPlayer));
        }
        handleServerAuctionState(res.auction);
        playSound('lot-pass');
        showBanner('info', 'You passed on the current player.');
      } catch (err) {
        playSound('error');
        showBanner(
          'error',
          err instanceof Error ? err.message : 'Unable to pass on this player.'
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!isDemo) {
      setIsSubmitting(true);
      try {
        const res = await emitPassLot();
        if (!res) {
          try {
            const restRes = await passRoomLotApi(normalizedCode);
            if (
              restRes.auction.status !== 'ACTIVE' ||
              restRes.auction.currentPlayerId !== auction.currentPlayerId ||
              sessionPlayers.length !== restRes.session.players.length
            ) {
              setSessionPlayers(
                restRes.session.players.map(mapSessionPlayerToUiPlayer)
              );
            }
            handleServerAuctionState(restRes.auction);
            playSound('lot-pass');
            showBanner('info', 'You passed on the current player.');
          } catch (err) {
            playSound('error');
            showBanner(
              'error',
              err instanceof Error
                ? err.message
                : 'Unable to pass on this player.'
            );
          }
        } else if (!res.ok) {
          playSound('error');
          showBanner('error', res.error);
        } else {
          playSound('lot-pass');
          showBanner('info', 'You passed on the current player.');
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Demo Mode pass
    if (!userFranchiseId || auction.leadingFranchiseId === userFranchiseId) return;
    playSound('lot-pass');
    const player =
      sessionPlayers.find((p) => p.id === auction.currentPlayerId) ??
      sessionPlayers[auction.currentPlayerIndex];
    setAuction((prev) => {
      if (!prev) return prev;
      if (prev.passedFranchiseIds.includes(userFranchiseId)) return prev;
      const evt: AuctionActivityItem = {
        id: `demo-pass-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'PASS',
        playerId: player.id,
        franchiseId: userFranchiseId,
        message: `You passed on ${player.name}.`,
      };
      return {
        ...prev,
        passedFranchiseIds: [...prev.passedFranchiseIds, userFranchiseId],
        activity: [evt, ...prev.activity],
      };
    });
    showBanner('info', 'You passed on this player.');
  };

  const handleSinglePlayerDropHammer = async () => {
    if (!isSinglePlayer || !auction || auction.status !== 'ACTIVE') return;
    setIsSubmitting(true);
    try {
      stopCountdown();
      const res = await singlePlayerResolveLotApi(normalizedCode);
      setSessionPlayers(res.session.players.map(mapSessionPlayerToUiPlayer));
      handleServerAuctionState(res.auction);
    } catch (err) {
      playSound('error');
      showBanner(
        'error',
        err instanceof Error ? err.message : 'Unable to drop hammer.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNextPlayer = async () => {
    if (!auction) return;
    const lotKey = `${auction.currentPlayerId ?? auction.currentPlayerIndex}:${auction.status}`;
    if (nextPlayerInFlightRef.current === lotKey) return;
    nextPlayerInFlightRef.current = lotKey;

    if (isSinglePlayer) {
      setIsSubmitting(true);
      try {
        singlePlayerResolvingRef.current = null;
        setOverlayDismissedLotId(null);
        const res = await singlePlayerNextPlayerApi(normalizedCode);
        setSessionPlayers(res.session.players.map(mapSessionPlayerToUiPlayer));
        handleServerAuctionState(res.auction);
      } catch (err) {
        playSound('error');
        showBanner(
          'error',
          err instanceof Error ? err.message : 'Unable to advance to next player.'
        );
      } finally {
        nextPlayerInFlightRef.current = null;
        setIsSubmitting(false);
      }
      return;
    }
    if (!isDemo) {
      setIsSubmitting(true);
      try {
        const res = await emitNextPlayer();
        if (!res) {
          try {
            singlePlayerResolvingRef.current = null;
            setOverlayDismissedLotId(null);
            const restRes = await nextRoomPlayerApi(normalizedCode);
            setSessionPlayers(
              restRes.session.players.map(mapSessionPlayerToUiPlayer)
            );
            handleServerAuctionState(restRes.auction);
          } catch (err) {
            playSound('error');
            showBanner(
              'error',
              err instanceof Error
                ? err.message
                : 'Unable to advance to next player.'
            );
          }
        } else if (!res.ok) {
          playSound('error');
          showBanner('error', res.error);
        }
      } finally {
        nextPlayerInFlightRef.current = null;
        setIsSubmitting(false);
      }
      return;
    }
    nextPlayerInFlightRef.current = null;

    // Demo Mode next player within active set -> Set Completion when set finishes
    stopCountdown();
    setOverlayDismissedLotId(null);

    const activeSetCode = (
      auction.currentSetCode ??
      sessionPlayers[auction.currentPlayerIndex]?.setCode ??
      'A'
    ).toUpperCase();

    const nextIdxInSet = sessionPlayers.findIndex((p, idx) => {
      const ps = auction.players[idx];
      const matchesSet = isMarqueeSetCode(activeSetCode)
        ? p.auctionTier === 'MARQUEE'
        : (p.setCode || '').toUpperCase() === activeSetCode;
      return matchesSet && ps?.status === 'UPCOMING';
    });

    if (nextIdxInSet === -1) {
      // Completed the active demo set!
      const setPlayers = sessionPlayers
        .map((p, idx) => ({ p, ps: auction.players[idx] }))
        .filter(({ p }) =>
          isMarqueeSetCode(activeSetCode)
            ? p.auctionTier === 'MARQUEE'
            : (p.setCode || '').toUpperCase() === activeSetCode
        );
      const meta = getSetMeta(activeSetCode);
      const totalSpentLakhs = setPlayers.reduce(
        (sum, { ps }) =>
          sum +
          (ps?.status === 'SOLD' && ps.soldPrice !== undefined
            ? croresToLakhs(ps.soldPrice)
            : 0),
        0
      );
      const remainingInPool = auction.players.filter(
        (ps) => ps.status === 'UPCOMING' || ps.status === 'IN_AUCTION'
      ).length;

      const completedSetSummary: CompletedSetSummary = {
        setCode: activeSetCode,
        setName: meta?.name ?? `Set ${activeSetCode}`,
        setCategory: meta?.category ?? setPlayers[0]?.p.setCategory ?? activeSetCode,
        totalPlayers: setPlayers.length,
        soldPlayers: setPlayers.filter(({ ps }) => ps?.status === 'SOLD').length,
        unsoldPlayers: setPlayers.filter(({ ps }) => ps?.status === 'UNSOLD').length,
        remainingInSet: 0,
        remainingInPool,
        totalAmountSpent: lakhsToCrores(totalSpentLakhs),
      };

      const remainingSetCodes = new Set<string>();
      sessionPlayers.forEach((p, idx) => {
        if (auction.players[idx]?.status === 'UPCOMING') {
          remainingSetCodes.add((p.setCode || '').toUpperCase());
        }
      });
      const nextCode = findNextMainSetCode(activeSetCode, remainingSetCodes);
      let nextSetSummary: NextSetSummary | null = null;
      if (nextCode) {
        const nextSetPlayers = sessionPlayers.filter(
          (p) => (p.setCode || '').toUpperCase() === nextCode
        );
        const nextMeta = getSetMeta(nextCode);
        nextSetSummary = {
          code: nextCode,
          name: nextMeta?.name ?? `Set ${nextCode}`,
          category:
            nextMeta?.category ?? nextSetPlayers[0]?.setCategory ?? nextCode,
          playerTier:
            nextMeta?.playerTier ?? nextSetPlayers[0]?.playerTier ?? 'Indian',
          totalPlayers: nextSetPlayers.length,
          remainingPlayers: nextSetPlayers.filter((p) => {
            const ps = auction.players.find((item) => item.id === p.id);
            return ps?.status === 'UPCOMING';
          }).length,
        };
      }

      if (nextSetSummary) {
        playSound('set-completed');
      } else {
        playSound('victory');
      }

      setAuction((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          status: nextSetSummary ? 'SET_COMPLETED' : 'COMPLETED',
          remainingSeconds: 0,
          hammerStage: 0,
          completedSetSummary,
          nextSetSummary,
          activity: [
            {
              id: `demo-set-done-${Date.now()}`,
              timestamp: formatTimeNow(),
              type: nextSetSummary ? 'SET_COMPLETED' : 'AUCTION_COMPLETED',
              message: nextSetSummary
                ? `${completedSetSummary.setName} completed!`
                : 'All main auction sets completed!',
            },
            ...prev.activity,
          ],
        };
      });
      return;
    }

    const nextPlayer = sessionPlayers[nextIdxInSet];
    playSound('player-intro');

    setAuction((prev) => {
      if (!prev) return prev;
      const updatedPlayers = prev.players.map((ps, idx) =>
        idx === nextIdxInSet
          ? { ...ps, status: 'IN_AUCTION' as Player['status'] }
          : ps
      );
      const evt: AuctionActivityItem = {
        id: `demo-open-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'LOT_OPEN',
        playerId: nextPlayer.id,
        playerName: nextPlayer.name,
        amount: nextPlayer.basePrice,
        message: `Auction opened for ${nextPlayer.name} at ${formatCrores(
          nextPlayer.basePrice
        )}.`,
      };
      return {
        ...prev,
        status: 'ACTIVE',
        currentSetCode: activeSetCode,
        currentPlayerIndex: nextIdxInSet,
        currentPlayerId: nextPlayer.id,
        currentBid: null,
        previousBid: null,
        leadingFranchiseId: null,
        nextValidBid: nextPlayer.basePrice,
        remainingSeconds: prev.timerDuration,
        hammerStage: 0,
        passedFranchiseIds: [],
        completedSetSummary: null,
        nextSetSummary: null,
        lastOutcome: null,
        players: updatedPlayers,
        activity: [evt, ...prev.activity],
      };
    });
  };

  const handleReauction = async () => {
    if (!auction) return;
    if (isSinglePlayer) {
      setIsSubmitting(true);
      try {
        singlePlayerResolvingRef.current = null;
        setOverlayDismissedLotId(null);
        const res = await singlePlayerReauctionApi(normalizedCode, true);
        setSessionPlayers(res.session.players.map(mapSessionPlayerToUiPlayer));
        handleServerAuctionState(res.auction);
      } catch (err) {
        playSound('error');
        showBanner(
          'error',
          err instanceof Error ? err.message : 'Unable to re-auction player.'
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    if (!isDemo) {
      setIsSubmitting(true);
      try {
        const res = await emitReauction(true);
        if (!res) {
          try {
            singlePlayerResolvingRef.current = null;
            setOverlayDismissedLotId(null);
            const restRes = await reauctionRoomLotApi(normalizedCode, true);
            setSessionPlayers(
              restRes.session.players.map(mapSessionPlayerToUiPlayer)
            );
            handleServerAuctionState(restRes.auction);
          } catch (err) {
            playSound('error');
            showBanner(
              'error',
              err instanceof Error
                ? err.message
                : 'Unable to re-auction player.'
            );
          }
        } else if (!res.ok) {
          playSound('error');
          showBanner('error', res.error);
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    stopCountdown();
    setOverlayDismissedLotId(null);
    const player =
      sessionPlayers.find((p) => p.id === auction.currentPlayerId) ??
      sessionPlayers[auction.currentPlayerIndex];
    setAuction((prev) =>
      prev
        ? {
            ...prev,
            status: 'ACTIVE',
            currentBid: null,
            previousBid: null,
            leadingFranchiseId: null,
            nextValidBid: player.basePrice,
            remainingSeconds: prev.timerDuration,
            hammerStage: 0,
            passedFranchiseIds: [],
            lastOutcome: null,
            introPhase: 'briefing',
            introPoolType: 'reauction',
            introPoolCode: 'REAUCTION',
            introCountdownEndsAt: null,
          }
        : prev
    );
  };

  const handleTogglePause = async () => {
    if (!auction) return;
    if (isSinglePlayer) {
      setIsSubmitting(true);
      try {
        const res = await singlePlayerPauseApi(
          normalizedCode,
          auction.status !== 'PAUSED'
        );
        handleServerAuctionState(res.auction);
      } catch (err) {
        playSound('error');
        showBanner(
          'error',
          err instanceof Error ? err.message : 'Unable to update pause state.'
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    if (!isDemo) {
      setIsSubmitting(true);
      try {
        const wasPaused = auction.status === 'PAUSED';
        const res = wasPaused
          ? await emitResumeAuction()
          : await emitPauseAuction();
        if (!res) {
          try {
            const restRes = await pauseRoomAuctionApi(
              normalizedCode,
              !wasPaused
            );
            handleServerAuctionState(restRes.auction);
          } catch (err) {
            playSound('error');
            showBanner(
              'error',
              err instanceof Error
                ? err.message
                : 'Unable to update pause state.'
            );
          }
        } else if (!res.ok) {
          playSound('error');
          showBanner('error', res.error);
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setAuction((prev) =>
      prev
        ? {
            ...prev,
            status: prev.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED',
          }
        : prev
    );
  };

  const handleEnterSet = async (setCode: string) => {
    if (!auction) return;
    const normalizedSet = setCode.trim().toUpperCase();

    if (isSinglePlayer) {
      setIsEnteringSet(true);
      try {
        singlePlayerResolvingRef.current = null;
        const res = await singlePlayerEnterSetApi(normalizedCode, normalizedSet, true);
        setSessionPlayers(res.session.players.map(mapSessionPlayerToUiPlayer));
        handleServerAuctionState(res.auction);
        playSound('selection');
        setOverlayDismissedLotId(null);
        setShowSetsModal(false);
        showBanner('success', `Reviewing Set ${normalizedSet} briefing`);
      } catch (err) {
        playSound('error');
        showBanner(
          'error',
          err instanceof Error ? err.message : 'Unable to enter set.'
        );
      } finally {
        setIsEnteringSet(false);
      }
      return;
    }

    if (!isDemo) {
      setIsEnteringSet(true);
      const res = await emitEnterSet(normalizedSet, true);
      if (!res) {
        try {
          const restRes = await enterSetApi(normalizedCode, normalizedSet, true);
          setSessionPlayers(
            restRes.session.players.map(mapSessionPlayerToUiPlayer)
          );
          handleServerAuctionState(
            mapSessionToAuctionStateSnapshot(restRes.session)
          );
          playSound('selection');
          setOverlayDismissedLotId(null);
          setShowSetsModal(false);
          showBanner('success', `Reviewing Set ${normalizedSet} briefing`);
        } catch (err) {
          playSound('error');
          showBanner(
            'error',
            err instanceof Error
              ? err.message
              : 'Unable to enter set. Check connection.'
          );
        } finally {
          setIsEnteringSet(false);
        }
        return;
      }
      setIsEnteringSet(false);
      if (!res.ok) {
        playSound('error');
        showBanner('error', res.error);
      } else {
        playSound('selection');
        setOverlayDismissedLotId(null);
        setShowSetsModal(false);
        showBanner('success', `Reviewing Set ${normalizedSet} briefing`);
      }
      return;
    }

    // Demo Mode set entry with strict sequential player-number order
    const currentP =
      sessionPlayers.find((p) => p.id === auction.currentPlayerId) ??
      sessionPlayers[auction.currentPlayerIndex];
    if (
      auction.status === 'ACTIVE' &&
      currentP?.setCode?.toUpperCase() === normalizedSet
    ) {
      setShowSetsModal(false);
      return;
    }

    if (auction.status === 'ACTIVE' && auction.currentBid !== null) {
      playSound('error');
      showBanner(
        'error',
        'Finish the current active bidding lot before switching sets.'
      );
      return;
    }

    const hasUpcomingInTarget = sessionPlayers.some((p, idx) => {
      const ps = auction.players[idx];
      return p.setCode?.toUpperCase() === normalizedSet && ps?.status === 'UPCOMING';
    });
    if (!hasUpcomingInTarget) {
      playSound('error');
      showBanner('error', `Set ${normalizedSet} is already completed.`);
      return;
    }

    stopCountdown();
    setOverlayDismissedLotId(null);

    const alreadyInitializedSet = auction.setOrders.some(
      (so) => so.setCode === normalizedSet
    );

    const nextCatalog = [...sessionPlayers];
    const nextStates = auction.players.map((ps, idx) =>
      idx === auction.currentPlayerIndex && ps.status === 'IN_AUCTION'
        ? { ...ps, status: 'UPCOMING' as Player['status'] }
        : ps
    );
    const nextSetOrders = [...auction.setOrders];

    if (!alreadyInitializedSet) {
      const targetIndices: number[] = [];
      nextCatalog.forEach((p, idx) => {
        if (
          p.setCode?.toUpperCase() === normalizedSet &&
          nextStates[idx]?.status === 'UPCOMING'
        ) {
          targetIndices.push(idx);
        }
      });
      const sequentialPairs = targetIndices
        .map((idx) => ({
          player: nextCatalog[idx],
          state: nextStates[idx],
        }))
        .sort((a, b) => compareSequentialPlayerOrder(a.player, b.player));
      targetIndices.forEach((slotIdx, i) => {
        nextCatalog[slotIdx] = sequentialPairs[i].player;
        nextStates[slotIdx] = sequentialPairs[i].state;
      });
      nextSetOrders.push({
        setCode: normalizedSet,
        randomizedPlayerIds: sequentialPairs.map((pair) => pair.player.id),
        currentPosition: 0,
        status: 'active',
      });
      setSessionPlayers(nextCatalog);
    }

    const nextIdx = nextCatalog.findIndex(
      (p, idx) =>
        p.setCode?.toUpperCase() === normalizedSet &&
        nextStates[idx]?.status === 'UPCOMING'
    );
    const nextPlayer = nextCatalog[nextIdx];
    nextStates[nextIdx] = {
      ...nextStates[nextIdx],
      status: 'IN_AUCTION',
    };
    playSound('player-intro');

    setAuction((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        status: 'ACTIVE',
        currentSetCode: normalizedSet,
        currentPlayerIndex: nextIdx,
        currentPlayerId: nextPlayer.id,
        currentBid: null,
        previousBid: null,
        leadingFranchiseId: null,
        nextValidBid: nextPlayer.basePrice,
        remainingSeconds: prev.timerDuration,
        hammerStage: 0,
        passedFranchiseIds: [],
        setOrders: nextSetOrders,
        completedSetSummary: null,
        nextSetSummary: null,
        lastOutcome: null,
        players: nextStates,
        introPhase: 'briefing',
        introPoolType: isMarqueeSetCode(normalizedSet) ? 'marquee' : 'set',
        introPoolCode: normalizedSet,
        introCountdownEndsAt: null,
      };
    });
    setShowSetsModal(false);
    showBanner('success', `Reviewing Set ${normalizedSet} briefing`);
  };

  const handleStartPoolIntro = async () => {
    if (
      !auction ||
      auction.introPhase !== 'briefing' ||
      introStartInFlightRef.current
    ) {
      return;
    }
    introStartInFlightRef.current = true;
    setIsStartingPoolIntro(true);

    if (isDemo) {
      setAuction((prev) =>
        prev
          ? {
              ...prev,
              introPhase: 'countdown',
              introCountdownEndsAt: new Date(Date.now() + 5000).toISOString(),
            }
          : prev
      );
      setIsStartingPoolIntro(false);
      return;
    }

    if (isSinglePlayer) {
      try {
        const res = await singlePlayerStartPoolIntroApi(normalizedCode);
        setSessionPlayers(res.session.players.map(mapSessionPlayerToUiPlayer));
        handleServerAuctionState(res.auction);
      } catch (err) {
        introStartInFlightRef.current = false;
        setIsStartingPoolIntro(false);
        playSound('error');
        showBanner(
          'error',
          err instanceof Error
            ? err.message
            : 'Unable to start auction countdown.'
        );
      }
      return;
    }

    const socketRes = await emitStartPoolIntro();
    if (!socketRes) {
      try {
        const restRes = await startRoomPoolIntroApi(normalizedCode);
        setSessionPlayers(
          restRes.session.players.map(mapSessionPlayerToUiPlayer)
        );
        handleServerAuctionState(restRes.auction);
      } catch (err) {
        introStartInFlightRef.current = false;
        setIsStartingPoolIntro(false);
        playSound('error');
        showBanner(
          'error',
          err instanceof Error
            ? err.message
            : 'Unable to start auction countdown.'
        );
      }
    } else if (!socketRes.ok) {
      introStartInFlightRef.current = false;
      setIsStartingPoolIntro(false);
      playSound('error');
      showBanner('error', socketRes.error);
    }
  };

  const handleCompletePoolIntro = async () => {
    if (
      !auction ||
      auction.introPhase !== 'countdown' ||
      introCompleteInFlightRef.current
    ) {
      return;
    }
    introCompleteInFlightRef.current = true;

    if (isDemo) {
      setAuction((prev) =>
        prev
          ? {
              ...prev,
              introPhase: 'none',
              introPoolType: null,
              introPoolCode: null,
              introCountdownEndsAt: null,
              remainingSeconds: prev.timerDuration,
              hammerStage: 0,
            }
          : prev
      );
      return;
    }

    if (isSinglePlayer) {
      const attemptComplete = async (attempt = 0): Promise<void> => {
        try {
          const res = await singlePlayerCompletePoolIntroApi(normalizedCode);
          setSessionPlayers(
            res.session.players.map(mapSessionPlayerToUiPlayer)
          );
          handleServerAuctionState(res.auction);
        } catch (err) {
          const errCode = (err as { code?: string } | null)?.code;
          if (
            (errCode === 'COUNTDOWN_IN_PROGRESS' || isTransientApiError(err)) &&
            attempt < 3
          ) {
            setTimeout(() => void attemptComplete(attempt + 1), 350);
            return;
          }
          introCompleteInFlightRef.current = false;
          void recoverSessionFromServer();
        }
      };
      await attemptComplete(0);
      return;
    }

    const socketRes = await emitCompletePoolIntro();
    if (!socketRes) {
      try {
        const restRes = await completeRoomPoolIntroApi(normalizedCode);
        setSessionPlayers(
          restRes.session.players.map(mapSessionPlayerToUiPlayer)
        );
        handleServerAuctionState(restRes.auction);
      } catch {
        introCompleteInFlightRef.current = false;
        void recoverSessionFromServer();
      }
    } else if (!socketRes.ok) {
      introCompleteInFlightRef.current = false;
      void recoverSessionFromServer();
    }
  };

  // Demo-only Rival Counter-Bid & End Lot helpers
  const handleDemoRivalBid = () => {
    if (!isDemo || !auction || auction.status !== 'ACTIVE') return;
    const rivals = auction.franchises.filter(
      (f) => f.id !== auction.leadingFranchiseId && f.id !== userFranchiseId && f.purse >= auction.nextValidBid
    );
    if (rivals.length === 0) return;
    const rival = rivals[Math.floor(Math.random() * rivals.length)];
    const bidAmt = auction.nextValidBid;
    const prevBid = auction.currentBid;
    const player =
      sessionPlayers.find((p) => p.id === auction.currentPlayerId) ??
      sessionPlayers[auction.currentPlayerIndex];

    stopCountdown();
    playSound('higher-bid');
    setAuction((prev) => {
      if (!prev) return prev;
      const evt: AuctionActivityItem = {
        id: `demo-rival-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'BID',
        playerId: player.id,
        playerName: player.name,
        franchiseId: rival.id,
        actorName: rival.shortName,
        previousAmount: prevBid,
        amount: bidAmt,
        message: `${rival.shortName} counter-bid ${formatCrores(bidAmt)}`,
      };
      return {
        ...prev,
        previousBid: prevBid,
        currentBid: bidAmt,
        leadingFranchiseId: rival.id,
        bidIncrement: getNextBidIncrement(bidAmt),
        nextValidBid: calculateNextValidBid(bidAmt, player.basePrice),
        remainingSeconds: prev.timerDuration,
        hammerStage: 0,
        activity: [evt, ...prev.activity],
      };
    });
  };

  const handleDemoEndLotNow = () => {
    if (!isDemo || !auction || auction.status !== 'ACTIVE') return;
    setAuction((prev) => (prev ? { ...prev, remainingSeconds: 1 } : prev));
  };

  const handleCopyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(normalizedCode);
      playSound('selection');
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  // =====================================================
  // LOADING / ERROR / NOT STARTED GUARDS (LIVE MODE)
  // =====================================================
  if (!isDemo && isLoadingRoom) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#071B35] text-white select-none px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <RefreshCw className="w-8 h-8 text-[#B8F34A] animate-spin" />
          <span className="font-game text-sm uppercase tracking-wider text-white/85">
            {isWakingDatabase
              ? `WAKING AUCTION DATABASE FOR #${normalizedCode}...`
              : `ENTERING AUCTION ROOM #${normalizedCode}...`}
          </span>
          {isWakingDatabase && (
            <span className="font-game text-xs text-[#35C5E8] max-w-sm">
              Reconnecting to idle PostgreSQL compute. Your auction state is safely persisted.
            </span>
          )}
        </div>
      </div>
    );
  }

  if (!isDemo && (roomLoadError || !room)) {
    return (
      <div className="relative min-h-screen flex items-center justify-center bg-[#071B35] text-white p-4">
        <StadiumIllustration showCrowd={true} showPitch={true} />
        <div className="relative z-10 game-card-elevated max-w-md w-full p-7 text-center border-2 border-[#FF5D68]/60">
          <AlertCircle className="w-12 h-12 text-[#FF5D68] mx-auto mb-3" />
          <h1 className="font-display text-3xl uppercase tracking-wide mb-2">
            AUCTION ROOM UNAVAILABLE
          </h1>
          <p className="text-xs sm:text-sm text-white/75 mb-6">
            {roomLoadError || `Room #${normalizedCode} could not be found.`}
          </p>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="arcade-btn arcade-btn-green w-full py-3 text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[#071B35]" />
              <span>RETRY LOADING SESSION</span>
            </button>
            <Link
              href={isSinglePlayer ? '/single-player' : '/rooms'}
              className="arcade-btn arcade-btn-dark w-full py-3 text-sm flex items-center justify-center"
            >
              {isSinglePlayer ? 'START NEW SOLO AUCTION' : 'FIND OR CREATE ROOM'}
            </Link>
            <Link
              href="/single-player"
              className="arcade-btn arcade-btn-dark w-full py-3 text-sm flex items-center justify-center"
            >
              PLAY VS AI
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isDemo && (!hasValidParticipantAccess || !room)) {
    const redirectTab =
      currentParticipant && !currentParticipant.selectedFranchise
        ? '?tab=franchises'
        : currentParticipant && !hasAcknowledgedCurrentRules
        ? '?tab=rules'
        : '';
    const safeCode = room?.code ?? normalizedCode;
    return (
      <div className="relative min-h-screen flex items-center justify-center bg-[#071B35] text-white p-4">
        <StadiumIllustration showCrowd={true} showPitch={true} />
        <div className="relative z-10 game-card-elevated max-w-md w-full p-7 text-center border-2 border-[#FF8138]/60">
          <BookOpen className="w-11 h-11 text-[#FFC94A] mx-auto mb-3" />
          <h1 className="font-display text-3xl uppercase tracking-wide mb-2">
            {isSinglePlayer
              ? 'SINGLE-PLAYER SESSION ACCESS REQUIRED'
              : room?.status === 'waiting'
              ? 'PRE-AUCTION SETUP REQUIRED'
              : !currentParticipant
              ? 'JOIN ROOM REQUIRED'
              : !currentParticipant.selectedFranchise
              ? 'FRANCHISE SELECTION REQUIRED'
              : 'AUCTION RULES ACKNOWLEDGEMENT REQUIRED'}
          </h1>
          <p className="text-xs sm:text-sm text-white/75 mb-6">
            {isSinglePlayer
              ? `Your session cookie for Solo Arena #${safeCode} was not found in this browser. Start a new solo auction or open it in the browser where it was created.`
              : room?.status === 'waiting'
              ? `Managers are still completing pre-auction setup for ${room.name}. Redirecting you to the lobby...`
              : !currentParticipant
              ? `You must join Room #${safeCode} and complete the pre-auction rules check before entering.`
              : 'Every participant must select a franchise and acknowledge the current auction rules before entering the arena.'}
          </p>
          <Link
            href={isSinglePlayer ? '/single-player' : `/lobby/${safeCode}${redirectTab}`}
            className="arcade-btn arcade-btn-green w-full py-3 text-sm flex items-center justify-center gap-2"
          >
            <span>
              {isSinglePlayer
                ? 'GO TO SINGLE-PLAYER SETUP'
                : `GO TO PRE-AUCTION LOBBY #${safeCode}`}
            </span>
            <ArrowRight className="w-4 h-4 text-[#071B35]" />
          </Link>
        </div>
      </div>
    );
  }

  if (isDemo && !demoGateCompleted && auction) {
    const cleanDemoName = demoUsername.trim();
    const demoReady = cleanDemoName.length >= 2 && Boolean(demoUserFranchiseId) && demoRulesChecked;
    const demoSetOverview = buildSetOverviewsFromPlayers(
      sessionPlayers.map((p) => toSetOverviewPlayer(p)),
      { roomStatus: 'waiting' }
    );

    const handleEnterDemoArena = () => {
      if (!demoReady) return;
      playSound('button-click');
      setAuction((prev) =>
        prev
          ? {
              ...prev,
              introPhase: 'briefing',
              introPoolType: isMarqueeSetCode(prev.currentSetCode ?? '')
                ? 'marquee'
                : 'set',
              introPoolCode: prev.currentSetCode ?? 'A',
              introCountdownEndsAt: null,
              franchises: prev.franchises.map((f) => ({
                ...f,
                participantId: f.id === demoUserFranchiseId ? 'demo-user' : null,
                managerName:
                  f.id === demoUserFranchiseId ? cleanDemoName : null,
              })),
            }
          : prev
      );
      setDemoGateCompleted(true);
    };

    return (
      <div className="relative min-h-screen flex flex-col justify-between bg-[#081529] text-white select-none p-4 sm:p-6 overflow-y-auto">
        <StadiumIllustration showCrowd={true} showPitch={true} />
        <div className="relative z-10 max-w-5xl mx-auto w-full space-y-6 my-4">
          <div className="game-card-elevated p-5 sm:p-7 border-2 border-[#FFC94A]/55 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <BookOpen className="w-4 h-4 text-[#FFC94A]" />
                <span className="font-game text-xs font-black tracking-widest text-[#FFC94A] uppercase">
                  PRE-AUCTION BRIEFING
                </span>
              </div>
              <h1 className="font-display text-3xl sm:text-5xl text-white uppercase tracking-wide leading-none">
                SETUP &amp; AUCTION RULES
              </h1>
              <p className="text-xs sm:text-sm text-white/75 mt-1.5">
                Enter your username, pick your franchise (₹100 Cr starting purse), preview the 15 player sets, and acknowledge the official rules before starting.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  playSound('button-click');
                  setSetsModalInitialCode(null);
                  setShowSetsModal(true);
                }}
                className="arcade-btn arcade-btn-dark px-4 py-2.5 text-xs uppercase border-[#35C5E8]/50 text-[#35C5E8] flex items-center gap-1.5"
              >
                <Layers className="w-4 h-4" />
                <span>Preview Player Sets (A–P)</span>
              </button>
              <Link
                href="/rooms"
                className="arcade-btn arcade-btn-dark px-4 py-2.5 text-xs uppercase"
              >
                Multiplayer Rooms
              </Link>
            </div>
          </div>

          <div className="game-card p-5 border border-white/15 bg-[#071B35]/90 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5">
                  YOUR USERNAME
                </label>
                <input
                  type="text"
                  minLength={2}
                  maxLength={30}
                  value={demoUsername}
                  onChange={(e) => setDemoUsername(e.target.value)}
                  placeholder="Enter your display username"
                  className="w-full bg-[#101C32] border-2 border-white/20 rounded-xl px-4 py-2.5 font-game font-bold text-white text-sm focus:border-[#B8F34A] outline-none"
                />
              </div>
              <div className="bg-[#101C32] border border-white/12 rounded-xl px-4 py-2.5 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-game uppercase text-white/55 block">
                    STARTING PURSE
                  </span>
                  <span className="font-numbers font-black text-xl text-[#B8F34A]">
                    ₹{INITIAL_PURSE_CRORES} Crore
                  </span>
                </div>
                <span className="text-[11px] font-game text-[#35C5E8] font-bold">
                  300 Official Players
                </span>
              </div>
            </div>

            <div>
              <span className="block font-game text-[11px] font-black uppercase text-white/80 mb-2">
                SELECT YOUR FRANCHISE
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {FRANCHISE_CATALOG.map((f) => {
                  const selected = f.id === demoUserFranchiseId;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        playSound('selection');
                        setDemoUserFranchiseId(f.id);
                      }}
                      className={`p-2.5 rounded-xl border-2 flex flex-col items-center text-center cursor-pointer transition-all ${
                        selected
                          ? 'bg-white/10 scale-[1.02]'
                          : 'bg-[#101C32] border-white/15 hover:border-white/35'
                      }`}
                      style={selected ? { borderColor: f.primaryColor } : undefined}
                    >
                      <FranchiseBadge
                        shortName={f.shortName}
                        primaryColor={f.primaryColor}
                        secondaryColor={f.secondaryColor}
                        textColor={f.textColor}
                        size="sm"
                        isActive={selected}
                      />
                      <span className="font-game font-black text-xs text-white mt-1.5">
                        {f.shortName}
                      </span>
                      <span className="text-[10px] text-white/60 truncate max-w-full">
                        {f.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 10 Official Rules */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {PRE_AUCTION_RULES.map((rule) => (
              <div
                key={rule.number}
                className="game-card p-4 border border-white/15 bg-[#071B35]/90"
              >
                <span className="px-2 py-0.5 rounded bg-[#FFC94A]/15 border border-[#FFC94A]/40 font-game font-black text-[10px] text-[#FFC94A] uppercase">
                  RULE {rule.number}
                </span>
                <h3 className="font-game font-black text-sm text-white uppercase mt-1.5">
                  {rule.title}
                </h3>
                <p className="text-xs font-game font-bold text-[#35C5E8] mt-0.5 mb-1.5">
                  {rule.summary}
                </p>
                <ul className="space-y-1 text-xs text-white/75">
                  {rule.details.map((d, i) => (
                    <li key={i}>• {d}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="game-card-elevated p-5 border-2 border-[#B8F34A]/60 bg-[#071B35]/95 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <label className="flex items-center gap-3 cursor-pointer select-none p-3 rounded-xl bg-[#101C32] border border-white/15 flex-1">
              <input
                type="checkbox"
                checked={demoRulesChecked}
                onChange={(e) => {
                  playSound('button-click');
                  setDemoRulesChecked(e.target.checked);
                }}
                className="w-5 h-5 accent-[#B8F34A] rounded cursor-pointer"
              />
              <span className="font-game font-bold text-xs sm:text-sm text-white">
                I have read and understood the auction rules.
              </span>
            </label>

            <button
              type="button"
              disabled={!demoReady}
              onClick={handleEnterDemoArena}
              className={`arcade-btn py-3.5 px-7 text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 ${
                demoReady
                  ? 'arcade-btn-green cursor-pointer'
                  : 'bg-white/10 text-white/40 border-white/10 cursor-not-allowed shadow-none'
              }`}
            >
              <Shield className="w-4 h-4 text-[#071B35]" />
              <span>READY FOR AUCTION</span>
              <ArrowRight className="w-4 h-4 text-[#071B35]" />
            </button>
          </div>
        </div>

        {showSetsModal && (
          <div
            className="fixed inset-0 z-[55] flex items-center justify-center p-2 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Demo Set Overview"
          >
            <div
              className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md"
              onClick={() => setShowSetsModal(false)}
            />
            <div className="relative z-10 w-full max-w-6xl game-card-elevated border-2 border-[#35C5E8]/55 overflow-hidden max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between px-4 py-3 bg-[#071B35] border-b border-white/15">
                <span className="font-game font-black text-xs uppercase text-white">
                  PLAYER POOL &amp; SET OVERVIEW (A → P &amp; SET O)
                </span>
                <button
                  type="button"
                  onClick={() => setShowSetsModal(false)}
                  className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto">
                <SetOverviewBrowser
                  sets={demoSetOverview.sets}
                  playersBySet={demoSetOverview.playersBySet}
                  setO={demoSetOverview.setO}
                  franchises={auction.franchises}
                  mode="demo"
                  isHost={true}
                  initialSelectedSetCode={setsModalInitialCode}
                  enterDisabledReason="Acknowledge the Auction Rules on the briefing screen first."
                  onEnterSet={() => setShowSetsModal(false)}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!isDemo && (!auction || !sessionInitialized || sessionPlayers.length === 0)) {
    const isBrokenSinglePlayer =
      isSinglePlayer && (!auction || sessionPlayers.length === 0);
    return (
      <div className="relative min-h-screen flex items-center justify-center bg-[#071B35] text-white p-4">
        <StadiumIllustration showCrowd={true} showPitch={true} />
        <div className="relative z-10 game-card-elevated max-w-md w-full p-7 text-center border-2 border-[#35C5E8]/60">
          {isBrokenSinglePlayer || !sessionInitialized ? (
            <AlertCircle className="w-10 h-10 text-[#FF5D68] mx-auto mb-3" />
          ) : (
            <RefreshCw className="w-9 h-9 text-[#35C5E8] animate-spin mx-auto mb-3" />
          )}
          <h2 className="font-display text-2xl uppercase tracking-wide mb-1">
            {isBrokenSinglePlayer
              ? 'AUCTION SESSION INCOMPLETE'
              : sessionInitialized
              ? 'SYNCING LIVE AUCTION...'
              : 'SESSION NOT INITIALIZED'}
          </h2>
          <p className="text-xs text-white/70 mb-4">
            {isBrokenSinglePlayer
              ? 'The single-player session did not return a valid player pool or auction state.'
              : !sessionInitialized
              ? 'No initialized auction session or player pool was found for this room.'
              : connectionStatus === 'connected'
              ? 'Loading authoritative room state...'
              : `Socket status: ${connectionStatus}. Showing database session once ready.`}
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="arcade-btn arcade-btn-green px-5 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#071B35]" />
              <span>RETRY</span>
            </button>
            <Link
              href={isSinglePlayer ? '/single-player' : `/lobby/${normalizedCode}`}
              className="arcade-btn arcade-btn-dark px-5 py-2.5 text-xs inline-flex items-center justify-center"
            >
              {isSinglePlayer ? 'BACK TO SOLO SETUP' : 'BACK TO LOBBY'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // TypeScript guard: auction is guaranteed non-null here
  if (!auction) {
    return (
      <div className="relative min-h-screen flex items-center justify-center bg-[#071B35] text-white p-4">
        <StadiumIllustration showCrowd={true} showPitch={true} />
        <div className="relative z-10 game-card-elevated max-w-md w-full p-7 text-center border-2 border-[#FF5D68]/60">
          <AlertCircle className="w-10 h-10 text-[#FF5D68] mx-auto mb-3" />
          <h2 className="font-display text-2xl uppercase tracking-wide mb-2">
            AUCTION STATE UNAVAILABLE
          </h2>
          <p className="text-xs text-white/75 mb-5">
            Unable to render the auction arena because session state is missing.
          </p>
          <Link
            href={isSinglePlayer ? '/single-player' : '/rooms'}
            className="arcade-btn arcade-btn-green w-full py-2.5 text-xs flex items-center justify-center"
          >
            {isSinglePlayer ? 'START NEW SOLO AUCTION' : 'BACK TO ROOMS'}
          </Link>
        </div>
      </div>
    );
  }

  const rawCatalogPlayers = isDemo ? sessionPlayers : sessionPlayers;
  const rawById = new Map(rawCatalogPlayers.map((p) => [p.id, p]));
  const catalogPlayers =
    !isDemo && auction.players.length > 0
      ? auction.players
          .map((ps) => rawById.get(ps.id))
          .filter((p): p is Player => Boolean(p))
      : rawCatalogPlayers;

  const activePlayer =
    catalogPlayers.find((p) => p.id === auction.currentPlayerId) ||
    catalogPlayers[auction.currentPlayerIndex] ||
    catalogPlayers[0];
  if (!activePlayer) {
    return (
      <div className="relative min-h-screen flex items-center justify-center bg-[#071B35] text-white p-4">
        <StadiumIllustration showCrowd={true} showPitch={true} />
        <div className="relative z-10 game-card-elevated max-w-md w-full p-7 text-center border-2 border-[#FF5D68]/60">
          <AlertCircle className="w-10 h-10 text-[#FF5D68] mx-auto mb-3" />
          <h2 className="font-display text-2xl uppercase tracking-wide mb-2">
            PLAYER POOL UNAVAILABLE
          </h2>
          <p className="text-xs text-white/75 mb-5">
            No active player lot could be loaded for this auction session.
          </p>
          <Link
            href={isSinglePlayer ? '/single-player' : '/rooms'}
            className="arcade-btn arcade-btn-green w-full py-2.5 text-xs flex items-center justify-center"
          >
            {isSinglePlayer ? 'START NEW SOLO AUCTION' : 'BACK TO ROOMS'}
          </Link>
        </div>
      </div>
    );
  }
  const userFranchise = userFranchiseId
    ? auction.franchises.find((f) => f.id === userFranchiseId)
    : undefined;
  const leadingFranchise = auction.leadingFranchiseId
    ? auction.franchises.find((f) => f.id === auction.leadingFranchiseId)
    : undefined;

  const currentLotKey = `${auction.currentPlayerId}:${auction.currentPlayerIndex}`;
  const activePendingBid =
    pendingUserBid &&
    auction.status === 'ACTIVE' &&
    pendingUserBid.lotKey === currentLotKey &&
    pendingUserBid.previousLeadingFranchiseId === auction.leadingFranchiseId &&
    auction.leadingFranchiseId !== pendingUserBid.franchiseId
      ? pendingUserBid
      : null;

  const displayedAuction: AuctionStateSnapshot = activePendingBid
    ? {
        ...auction,
        previousBid: auction.currentBid,
        currentBid: activePendingBid.expectedAmount,
        leadingFranchiseId: activePendingBid.franchiseId,
        bidIncrement: activePendingBid.bidIncrement,
        nextValidBid: activePendingBid.nextValidBid,
        remainingSeconds: auction.timerDuration,
        hammerStage: 0,
      }
    : auction;

  const effectiveLeadingFranchise = displayedAuction.leadingFranchiseId
    ? auction.franchises.find((f) => f.id === displayedAuction.leadingFranchiseId)
    : undefined;
  const inspectedFranchise = inspectedFranchiseId
    ? auction.franchises.find((f) => f.id === inspectedFranchiseId)
    : undefined;

  const hasPassed = userFranchise
    ? auction.passedFranchiseIds.includes(userFranchise.id)
    : false;
  const onlineCount = room
    ? room.participants.filter((p) => p.isOnline).length
    : 1;

  const profileLotState = profilePlayer
    ? auction.players.find((p) => p.id === profilePlayer.id)
    : undefined;
  const profileSoldFranchise = profileLotState?.soldToFranchiseId
    ? auction.franchises.find((f) => f.id === profileLotState.soldToFranchiseId)
    : undefined;

  const showSoldOverlay =
    auction.status === 'SOLD' &&
    Boolean(leadingFranchise) &&
    overlayDismissedLotId !== activePlayer.id;
  const showUnsoldOverlay =
    auction.status === 'UNSOLD' && overlayDismissedLotId !== activePlayer.id;

  const playerStateById = new Map(auction.players.map((ps) => [ps.id, ps]));
  const liveOverviewPlayers = catalogPlayers.map((p) => {
    const ps = playerStateById.get(p.id);
    return toSetOverviewPlayer(
      p,
      ps
        ? {
            status: ps.status,
            soldPrice: ps.soldPrice,
            soldToFranchiseId: ps.soldToFranchiseId,
          }
        : undefined
    );
  });
  const liveSetOverview = buildSetOverviewsFromPlayers(liveOverviewPlayers, {
    currentPlayerId: activePlayer.id,
    setOUnSoldLog: auction.setOUnSoldLog,
    roomStatus: room?.status ?? null,
  });
  const enterSetBlockedReason =
    auction.status === 'ACTIVE' && auction.currentBid !== null
      ? 'Finish or resolve the active bidding lot before switching to another set.'
      : null;

  const activeSetCode = (
    auction.currentSetCode ??
    activePlayer.setCode ??
    'A'
  ).toUpperCase();
  const activeSetPlayers = catalogPlayers.filter((p) =>
    isMarqueeSetCode(activeSetCode)
      ? p.auctionTier === 'MARQUEE'
      : (p.setCode || '').toUpperCase() === activeSetCode
  );
  const currentLotBidderIds = Array.from(
    new Set(
      auction.activity
        .filter((e) => e.type === 'BID' && e.playerId === activePlayer.id && e.franchiseId)
        .map((e) => e.franchiseId as string)
    )
  ).filter((fid) => !auction.passedFranchiseIds.includes(fid));
  const activeCompetitors = auction.franchises.filter((f) =>
    currentLotBidderIds.includes(f.id)
  );
  const isBiddingWar =
    auction.status === 'ACTIVE' && activeCompetitors.length >= 2;
  const latestCommentary = auction.activity[0]?.message ?? null;
  const activeSetProcessedOrLive = activeSetPlayers.filter((p) => {
    const st = playerStateById.get(p.id)?.status ?? p.status;
    return st === 'SOLD' || st === 'UNSOLD' || st === 'IN_AUCTION';
  }).length;
  const activeSetRemaining = activeSetPlayers.filter((p) => {
    const st = playerStateById.get(p.id)?.status ?? p.status;
    return st === 'UPCOMING';
  }).length;

  const showSetCompletionOverlay =
    auction.status === 'SET_COMPLETED' || auction.status === 'COMPLETED';

  const effectiveCompletedSetSummary =
    auction.completedSetSummary ??
    (() => {
      const setMeta = getSetMeta(activeSetCode);
      const setSpentLakhs = activeSetPlayers.reduce((sum, p) => {
        const ps = playerStateById.get(p.id);
        return (
          sum +
          (ps?.status === 'SOLD' && ps.soldPrice !== undefined
            ? croresToLakhs(ps.soldPrice)
            : 0)
        );
      }, 0);
      return {
        setCode: activeSetCode,
        setName: setMeta?.name ?? `Set ${activeSetCode}`,
        setCategory:
          setMeta?.category ?? activeSetPlayers[0]?.setCategory ?? activeSetCode,
        totalPlayers: activeSetPlayers.length,
        soldPlayers: activeSetPlayers.filter(
          (p) => playerStateById.get(p.id)?.status === 'SOLD'
        ).length,
        unsoldPlayers: activeSetPlayers.filter(
          (p) => playerStateById.get(p.id)?.status === 'UNSOLD'
        ).length,
        remainingInSet: activeSetRemaining,
        remainingInPool: auction.players.filter(
          (ps) => ps.status === 'UPCOMING' || ps.status === 'IN_AUCTION'
        ).length,
        totalAmountSpent: lakhsToCrores(setSpentLakhs),
      };
    })();

  const overallStats = {
    totalPlayers: catalogPlayers.length,
    soldPlayers: auction.players.filter((ps) => ps.status === 'SOLD').length,
    unsoldPlayers: auction.players.filter((ps) => ps.status === 'UNSOLD').length,
    totalAmountSpent: lakhsToCrores(
      auction.players.reduce(
        (sum, ps) =>
          sum +
          (ps.status === 'SOLD' && ps.soldPrice !== undefined
            ? croresToLakhs(ps.soldPrice)
            : 0),
        0
      )
    ),
    setOUnsoldCount: auction.setOUnSoldLog.length,
  };

  const exitDestination = isDemo ? '/' : isSinglePlayer ? '/single-player' : '/rooms';

  const handleConfirmExit = () => {
    playSound('button-click');
    stopCountdown();
    stopMusic(500);
    setShowExitConfirm(false);
    router.push(exitDestination);
  };

  if (auction.introPhase === 'briefing') {
    const briefingData = buildPoolBriefingData(auction, catalogPlayers);
    const showFullOnboarding = isInitialSessionOnboarding(auction);
    const managerDisplayName =
      (isDemo
        ? demoUsername
        : currentParticipant?.displayName ?? userFranchise?.managerName) ||
      'Manager';

    return (
      <>
        {showFullOnboarding ? (
          <PreAuctionOnboardingScreen
            roomCode={normalizedCode}
            auction={auction}
            briefing={briefingData}
            catalogPlayers={catalogPlayers}
            userFranchise={userFranchise}
            managerName={managerDisplayName}
            isSinglePlayer={isSinglePlayer}
            isDemo={isDemo}
            aiOpponentCount={
              room?.aiOpponentCount ??
              Math.max(0, auction.franchises.length - 1)
            }
            aiDifficulty={auction.aiDifficulty ?? room?.aiDifficulty ?? null}
            canStartAuction={isHost}
            isStarting={isStartingPoolIntro}
            onStartAuction={handleStartPoolIntro}
            onInspectPlayer={(p) => setProfilePlayer(p)}
            onRequestExit={() => setShowExitConfirm(true)}
          />
        ) : (
          <PoolBriefingScreen
            roomCode={normalizedCode}
            briefing={briefingData}
            userFranchise={userFranchise}
            canStartAuction={isHost}
            isStarting={isStartingPoolIntro}
            onStartAuction={handleStartPoolIntro}
            onInspectPlayer={(p) => setProfilePlayer(p)}
            onRequestExit={() => setShowExitConfirm(true)}
          />
        )}

        <PlayerProfileModal
          player={profilePlayer}
          lotStatus={profileLotState?.status}
          soldPrice={profileLotState?.soldPrice}
          soldToFranchise={profileSoldFranchise}
          currentBid={null}
          isOpen={Boolean(profilePlayer)}
          onClose={() => setProfilePlayer(null)}
        />

        <ConfirmModal
          isOpen={showExitConfirm}
          title="EXIT AUCTION?"
          message={
            isSinglePlayer
              ? 'Your solo auction progress is saved on the server. You can resume later from the Solo Setup screen.'
              : isDemo
              ? 'Leaving Demo Mode will reset your local practice session.'
              : 'Are you sure you want to leave the live auction arena? You can rejoin from the room lobby.'
          }
          confirmLabel="EXIT AUCTION"
          cancelLabel="KEEP BROWSING"
          tone="danger"
          onConfirm={handleConfirmExit}
          onCancel={() => setShowExitConfirm(false)}
        />
      </>
    );
  }

  if (auction.introPhase === 'countdown') {
    const briefingData = buildPoolBriefingData(auction, catalogPlayers);
    return (
      <AuctionCountdownOverlay
        poolBadge={briefingData.badgeLabel}
        poolTitle={briefingData.title}
        playerCount={briefingData.stats.totalPlayers}
        countdownEndsAt={auction.introCountdownEndsAt ?? null}
        serverClockOffsetMs={serverClockOffsetMsRef.current}
        firstPlayer={activePlayer}
        onCountdownComplete={handleCompletePoolIntro}
      />
    );
  }

  return (
    <div className="relative min-h-[100dvh] flex flex-col justify-between bg-[#081529] text-white select-none overflow-x-hidden">
      {/* 1. Night Cricket Stadium Background */}
      <StadiumIllustration showCrowd={true} showPitch={true} />

      {dbReconnectNotice && (
        <div
          role="status"
          data-testid="auction-db-reconnecting-banner"
          className="relative z-40 mx-auto mt-2 max-w-3xl w-[calc(100%-1.5rem)] px-3.5 py-2 rounded-xl bg-[#071B35]/95 border border-[#35C5E8]/60 text-[#9CE7FA] text-xs font-game font-bold flex items-center justify-between gap-3 shadow-lg backdrop-blur-md"
        >
          <div className="flex items-center gap-2 min-w-0">
            <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-[#35C5E8]" />
            <span className="truncate">{dbReconnectNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => void recoverSessionFromServer()}
            className="px-2.5 py-1 rounded-lg bg-[#35C5E8]/20 hover:bg-[#35C5E8]/35 border border-[#35C5E8]/50 text-white text-[11px] uppercase shrink-0 cursor-pointer"
          >
            Sync State
          </button>
        </div>
      )}

      {/* ================================================= */}
      {/* MOBILE PORTRAIT & LANDSCAPE ARENA (< lg)          */}
      {/* ================================================= */}
      <MobileAuctionArena
        roomCode={normalizedCode}
        roomName={room?.name || 'Interactive Auction Demo'}
        isDemo={isDemo}
        isSinglePlayer={isSinglePlayer}
        isHost={isHost}
        connectionStatus={connectionStatus}
        isHttpSyncActive={isMultiplayerHttpSyncActive}
        aiDifficulty={auction.aiDifficulty ?? room?.aiDifficulty ?? null}
        aiOpponentCount={room?.aiOpponentCount ?? Math.max(0, auction.franchises.length - 1)}
        onlineCount={onlineCount}
        totalParticipants={room?.participants.length ?? 0}
        auction={displayedAuction}
        activePlayer={activePlayer}
        catalogPlayers={catalogPlayers}
        activeSetCode={activeSetCode}
        activeSetProgress={{
          processedOrActiveInSet: activeSetProcessedOrLive,
          totalInSet: activeSetPlayers.length,
          remainingInSet: activeSetRemaining,
        }}
        userFranchise={userFranchise}
        leadingFranchise={effectiveLeadingFranchise}
        aiPendingFranchise={
          displayedAuction.aiPendingFranchiseId
            ? auction.franchises.find((f) => f.id === displayedAuction.aiPendingFranchiseId)
            : undefined
        }
        hasPassed={hasPassed}
        isSubmitting={isSubmitting}
        isPendingBid={Boolean(activePendingBid)}
        copiedCode={copiedCode}
        feedbackBanner={feedbackBanner}
        onPlaceBid={handlePlaceBid}
        onPass={handlePass}
        onTogglePause={handleTogglePause}
        onSinglePlayerDropHammer={
          isSinglePlayer ? handleSinglePlayerDropHammer : undefined
        }
        onNextPlayer={!isDemo && isHost ? handleNextPlayer : undefined}
        onReAuction={!isDemo && isHost ? handleReauction : undefined}
        onSimulateRivalBid={isDemo ? handleDemoRivalBid : undefined}
        onDemoDropHammer={isDemo ? handleDemoEndLotNow : undefined}
        onDemoNextPlayer={isDemo ? handleNextPlayer : undefined}
        onInspectPlayer={(p) => setProfilePlayer(p)}
        onInspectFranchise={(id) => setInspectedFranchiseId(id)}
        onOpenSets={(setCode) => {
          setSetsModalInitialCode(setCode ?? null);
          setShowSetsModal(true);
        }}
        onOpenComparison={() => setShowComparisonModal(true)}
        onOpenParticipants={() => setShowParticipantsDrawer(true)}
        onOpenGuide={() => setShowGuideModal(true)}
        onOpenFeedback={() => setShowFeedbackModal(true)}
        onCopyRoomCode={handleCopyRoomCode}
        onRequestExit={() => setShowExitConfirm(true)}
      />

      {/* ================================================= */}
      {/* DESKTOP WIDE-SCREEN AUCTION ARENA (lg+)           */}
      {/* ================================================= */}
      <div className="hidden lg:flex flex-col justify-between flex-1 min-h-0">
      {/* 2. Top Utility Header (Room Controls separated from Bidding Controls) + Scoreboard */}
      <header className="relative z-30 flex flex-col bg-[#06152A]/95 border-b border-white/12 backdrop-blur-md">
        <div className="px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 max-w-7xl mx-auto w-full">
          {/* Left: Room Code, Status & My Franchise Trigger */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleCopyRoomCode}
              title="Copy room code"
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0D213D] border border-[#35C5E8]/35 hover:border-[#35C5E8] text-xs cursor-pointer shrink-0 transition-colors"
            >
              <span className="font-numbers font-black text-[#FFC94A] tracking-wider">
                #{normalizedCode}
              </span>
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-[#B8F34A]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#35C5E8]" />
              )}
            </button>

            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-game font-black uppercase shrink-0 ${
                isDemo
                  ? 'bg-[#FF8138]/20 text-[#FF8138] border border-[#FF8138]/40'
                  : isSinglePlayer
                  ? 'bg-[#35C5E8]/15 text-[#35C5E8] border border-[#35C5E8]/35'
                  : connectionStatus === 'connected'
                  ? 'bg-[#B8F34A]/15 text-[#B8F34A] border border-[#B8F34A]/35'
                  : sessionInitialized
                  ? 'bg-[#35C5E8]/15 text-[#35C5E8] border border-[#35C5E8]/35'
                  : 'bg-[#FF5D68]/15 text-[#FF5D68] border border-[#FF5D68]/35'
              }`}
            >
              {isDemo ? (
                'DEMO MODE'
              ) : isSinglePlayer ? (
                `SOLO VS ${room?.aiOpponentCount ?? Math.max(0, auction.franchises.length - 1)} AI • ${(
                  auction.aiDifficulty ??
                  room?.aiDifficulty ??
                  'medium'
                ).toUpperCase()}`
              ) : connectionStatus === 'connected' ? (
                <>
                  <Wifi className="w-3 h-3" /> LIVE
                </>
              ) : sessionInitialized ? (
                <>
                  <Wifi className="w-3 h-3" /> LIVE SYNC
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3" /> {connectionStatus}
                </>
              )}
            </span>

            {/* My Franchise Dedicated Quick Button */}
            {userFranchise && (
              <button
                type="button"
                onClick={() => {
                  playSound('button-click');
                  setInspectedFranchiseId(userFranchise.id);
                }}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#102847]/90 border hover:brightness-110 transition-all cursor-pointer min-w-0"
                style={{ borderColor: userFranchise.primaryColor }}
              >
                <FranchiseBadge
                  shortName={userFranchise.shortName}
                  primaryColor={userFranchise.primaryColor}
                  secondaryColor={userFranchise.secondaryColor}
                  textColor={userFranchise.textColor}
                  size="xs"
                />
                <div className="text-left leading-none min-w-0">
                  <span className="text-[10px] font-game font-bold text-white/80 uppercase block truncate max-w-[120px]">
                    {userFranchise.shortName}
                  </span>
                  <span className="font-numbers font-black text-xs text-[#B8F34A] truncate block mt-0.5">
                    {formatCrores(userFranchise.purse)} • {userFranchise.slotsFilled}/{userFranchise.totalSlots}
                  </span>
                </div>
              </button>
            )}
          </div>

          {/* Right: Host Control + Utility Actions with breathing room */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Host Pause/Resume Control */}
            {isHost &&
              (auction.status === 'ACTIVE' || auction.status === 'PAUSED') && (
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5 text-[#FFC94A] border-[#FFC94A]/40"
                  title={auction.status === 'PAUSED' ? 'Resume Auction' : 'Pause Auction'}
                >
                  {auction.status === 'PAUSED' ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline">
                    {auction.status === 'PAUSED' ? 'RESUME' : 'PAUSE'}
                  </span>
                </button>
              )}

            {/* Team Comparison & Final Squads Toggle */}
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setShowComparisonModal(true);
              }}
              data-testid="live-team-comparison-btn"
              className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5 border-[#B8F34A]/35 hover:border-[#B8F34A] text-[#B8F34A]"
              title="Team Comparison & Squad Summary"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">TEAMS</span>
            </button>

            {/* Sets Overview & Preview Toggle */}
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setSetsModalInitialCode(null);
                setShowSetsModal(true);
              }}
              data-testid="live-sets-btn"
              className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5 border-[#FFC94A]/35 hover:border-[#FFC94A] text-[#FFC94A]"
              title="Open Set Overview & Preview"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">SETS</span>
            </button>

            {/* Participants Panel Toggle */}
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setShowParticipantsDrawer(true);
              }}
              className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5 border-white/15"
              title="View participants and room status"
            >
              <Users className="w-3.5 h-3.5 text-[#35C5E8]" />
              <span className="font-numbers">
                {isDemo
                  ? 'DEMO'
                  : isSinglePlayer
                  ? `1+${room?.aiOpponentCount ?? Math.max(0, auction.franchises.length - 1)} AI`
                  : `${onlineCount}/${room?.participants.length ?? 0}`}
              </span>
            </button>

            {/* Feedback & Guide */}
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setShowFeedbackModal(true);
              }}
              className="arcade-btn arcade-btn-dark px-2.5 py-1.5 text-xs flex items-center gap-1 border-white/15"
              title="Send feedback or report issue"
              aria-label="Send feedback"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-[#35C5E8]" />
            </button>

            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setShowMobileActivity((prev) => !prev);
              }}
              className="lg:hidden arcade-btn arcade-btn-dark px-2.5 py-1.5 text-xs flex items-center gap-1"
              title="Toggle live activity"
            >
              <Activity className="w-3.5 h-3.5 text-[#B8F34A]" />
            </button>

            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setShowGuideModal(true);
              }}
              className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5 text-white/85 border-white/15"
              title="How to Play"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#FFC94A]" />
              <span className="hidden xl:inline">GUIDE</span>
            </button>

            <AudioControlPill compact />

            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setShowExitConfirm(true);
              }}
              className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5 text-[#FF5D68] border-[#FF5D68]/30 hover:border-[#FF5D68] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">EXIT</span>
            </button>
          </div>
        </div>

        {/* Area A: Horizontal Franchise Scoreboard */}
        <GameFranchiseBar
          franchises={auction.franchises}
          leadingFranchiseId={auction.leadingFranchiseId}
          userFranchiseId={userFranchiseId}
          passedFranchiseIds={
            auction.status === 'ACTIVE' ? auction.passedFranchiseIds : []
          }
          aiPendingFranchiseId={
            auction.status === 'ACTIVE' ? auction.aiPendingFranchiseId : null
          }
          onInspectFranchise={(id) => {
            playSound('selection');
            setInspectedFranchiseId(id);
          }}
        />
      </header>

      {/* Friendly Presence Toast */}
      {presenceToast && (
        <div
          role="status"
          className="fixed top-24 right-4 z-50 px-4 py-2 rounded-xl bg-[#071B35]/95 border-2 border-[#35C5E8] text-xs font-game font-bold text-white shadow-xl animate-in fade-in slide-in-from-right duration-200"
        >
          {presenceToast}
        </div>
      )}

      {/* 3. Main Central Arena: Player Stage + Live Bidding + Right Activity Panel */}
      <main className="relative z-10 flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-3 lg:py-4 w-full flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* Area B & C: Current Player Presentation + Live Bidding Area */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-4 min-w-0">
            <GamePlayerStage
              player={activePlayer}
              lotNumber={auction.currentPlayerIndex + 1}
              totalLots={catalogPlayers.length}
              setProgress={{
                setCode: activeSetCode,
                processedOrActiveInSet: activeSetProcessedOrLive,
                totalInSet: activeSetPlayers.length,
                remainingInSet: activeSetRemaining,
              }}
              currentBid={displayedAuction.currentBid}
              nextValidBid={displayedAuction.nextValidBid}
              leadingFranchise={effectiveLeadingFranchise}
              auctionStatus={displayedAuction.status}
              hammerStage={displayedAuction.hammerStage}
              activeCompetitors={activeCompetitors}
              isBiddingWar={isBiddingWar}
              latestCommentary={latestCommentary}
              onOpenProfile={() => setProfilePlayer(activePlayer)}
              onOpenSets={() => {
                playSound('button-click');
                setSetsModalInitialCode(activeSetCode);
                setShowSetsModal(true);
              }}
            />

            <GameBiddingPanel
              player={activePlayer}
              auctionStatus={displayedAuction.status}
              currentBid={displayedAuction.currentBid}
              nextValidBid={displayedAuction.nextValidBid}
              timerSeconds={displayedAuction.remainingSeconds}
              maxTimerSeconds={displayedAuction.timerDuration}
              hammerStage={displayedAuction.hammerStage}
              userFranchise={userFranchise}
              leadingFranchise={effectiveLeadingFranchise}
              passedFranchiseIds={displayedAuction.passedFranchiseIds}
              activeCompetitors={activeCompetitors}
              isBiddingWar={isBiddingWar}
              latestCommentary={latestCommentary}
              aiPendingFranchise={
                displayedAuction.aiPendingFranchiseId
                  ? auction.franchises.find(
                      (f) => f.id === displayedAuction.aiPendingFranchiseId
                    )
                  : undefined
              }
              hasPassed={hasPassed}
              isConnected={isSinglePlayer || sessionInitialized || connectionStatus === 'connected'}
              isDemo={isDemo}
              isSinglePlayer={isSinglePlayer}
              isHost={isHost}
              isSubmitting={isSubmitting}
              isPendingBid={Boolean(activePendingBid)}
              feedbackBanner={feedbackBanner}
              onPlaceBid={handlePlaceBid}
              onPass={handlePass}
              onSinglePlayerDropHammer={
                isSinglePlayer ? handleSinglePlayerDropHammer : undefined
              }
              onNextPlayer={!isDemo && isHost ? handleNextPlayer : undefined}
              onReAuction={!isDemo && isHost ? handleReauction : undefined}
              onSimulateRivalBid={isDemo ? handleDemoRivalBid : undefined}
              onDemoDropHammer={isDemo ? handleDemoEndLotNow : undefined}
              onDemoNextPlayer={isDemo ? handleNextPlayer : undefined}
            />
          </div>

          {/* Area D: My Franchise Panel + Live Activity Panel (Desktop) */}
          <div className="lg:col-span-4 xl:col-span-3 space-y-4 min-w-0">
            {userFranchise && (
              <MyFranchisePanel
                franchise={userFranchise}
                username={
                  currentParticipant?.displayName ?? userFranchise.managerName
                }
                gameMode={isSinglePlayer ? 'single_player' : 'multiplayer'}
                aiDifficulty={auction.aiDifficulty ?? room?.aiDifficulty ?? null}
                onInspectSquad={() => {
                  playSound('button-click');
                  setInspectedFranchiseId(userFranchise.id);
                }}
              />
            )}
            {isSinglePlayer && auction.soloInsight && activePlayer && (
              <SoloAiInsightPanel
                insight={auction.soloInsight}
                playerName={activePlayer.name}
                primaryRole={activePlayer.role}
                userFranchise={userFranchise}
                activity={auction.activity}
              />
            )}
            <div className="hidden lg:block">
              <GameActivitySidebar
                activity={auction.activity}
                franchises={auction.franchises}
                playersCatalog={catalogPlayers}
                setOUnSoldLog={auction.setOUnSoldLog}
                isDemo={isDemo}
                onInspectPlayer={(p) => setProfilePlayer(p)}
              />
            </div>
          </div>
        </div>

        {/* Mobile/Tablet Activity Overlay */}
        {showMobileActivity && (
          <div className="lg:hidden fixed inset-0 z-40 flex items-end sm:items-center justify-center p-3 bg-black/70 backdrop-blur-sm">
            <div className="relative w-full max-w-md max-h-[75vh] overflow-hidden rounded-3xl">
              <button
                type="button"
                onClick={() => setShowMobileActivity(false)}
                className="absolute top-3 right-3 z-20 w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white flex items-center justify-center cursor-pointer"
                aria-label="Close activity panel"
              >
                <X className="w-4 h-4" />
              </button>
              <GameActivitySidebar
                activity={auction.activity}
                franchises={auction.franchises}
                playersCatalog={catalogPlayers}
                setOUnSoldLog={auction.setOUnSoldLog}
                isDemo={isDemo}
                onInspectPlayer={(p) => setProfilePlayer(p)}
              />
            </div>
          </div>
        )}
      </main>

      {/* 4. Area E: Upcoming Players Strip */}
      <GameBottomQueue
        playersCatalog={catalogPlayers}
        playerStates={auction.players}
        activePlayerId={activePlayer.id}
        currentSetCode={activeSetCode}
        onInspectPlayer={(p) => setProfilePlayer(p)}
      />
      </div>

      {/* 5. Sold, Unsold & Set Completion Overlays */}
      {showSoldOverlay && leadingFranchise && (
        <GameSoldOverlay
          player={activePlayer}
          soldPrice={auction.currentBid ?? activePlayer.basePrice}
          winningFranchise={leadingFranchise}
          isUserWinner={leadingFranchise.id === userFranchiseId}
          canControlLot={isHost}
          onNextPlayer={handleNextPlayer}
          onDismiss={() => setOverlayDismissedLotId(activePlayer.id)}
        />
      )}

      {showUnsoldOverlay && (
        <GameUnsoldOverlay
          player={activePlayer}
          canControlLot={isHost}
          onNextPlayer={handleNextPlayer}
          onReAuction={handleReauction}
          onDismiss={() => setOverlayDismissedLotId(activePlayer.id)}
        />
      )}

      {showSetCompletionOverlay && (
        <SetCompletionOverlay
          isFinalAuctionComplete={auction.status === 'COMPLETED'}
          completedSet={effectiveCompletedSetSummary}
          nextSet={auction.nextSetSummary}
          overallStats={overallStats}
          canControlSet={isHost}
          isSubmittingNextSet={isEnteringSet}
          hasUserFranchise={Boolean(userFranchise)}
          isDemo={isDemo}
          isSinglePlayer={isSinglePlayer}
          onContinueToNextSet={(nextCode) => handleEnterSet(nextCode)}
          onPreviewNextSet={(nextCode) => {
            setSetsModalInitialCode(nextCode);
            setShowSetsModal(true);
          }}
          onViewAllSets={() => {
            setSetsModalInitialCode(null);
            setShowSetsModal(true);
          }}
          onViewMySquad={() => {
            if (userFranchise) {
              setInspectedFranchiseId(userFranchise.id);
            }
          }}
          onViewTeamComparison={() => setShowComparisonModal(true)}
        />
      )}

      <ConfirmModal
        isOpen={showExitConfirm}
        title="EXIT AUCTION?"
        message={
          isSinglePlayer
            ? 'Your solo auction progress is saved on the server. You can resume later from the Solo Setup screen.'
            : isDemo
            ? 'Leaving Demo Mode will reset your local practice session.'
            : 'Are you sure you want to leave the live auction arena? You can rejoin from the room lobby.'
        }
        confirmLabel="EXIT AUCTION"
        cancelLabel="KEEP BIDDING"
        tone="danger"
        onConfirm={handleConfirmExit}
        onCancel={() => setShowExitConfirm(false)}
      />

      {/* 6. Modals & Drawers */}
      <PlayerProfileModal
        player={profilePlayer}
        lotStatus={profileLotState?.status}
        soldPrice={profileLotState?.soldPrice}
        soldToFranchise={profileSoldFranchise}
        currentBid={
          profilePlayer?.id === activePlayer.id ? auction.currentBid : null
        }
        insight={
          isSinglePlayer &&
          profilePlayer &&
          auction.soloInsight?.playerId === profilePlayer.id
            ? auction.soloInsight
            : null
        }
        isOpen={Boolean(profilePlayer)}
        onClose={() => setProfilePlayer(null)}
      />

      <MyFranchiseDrawer
        isOpen={Boolean(inspectedFranchise)}
        onClose={() => setInspectedFranchiseId(null)}
        franchise={inspectedFranchise}
        isOwnFranchise={inspectedFranchise?.id === userFranchiseId}
        playersCatalog={catalogPlayers}
        onInspectPlayer={(p) => setProfilePlayer(p)}
      />

      <ParticipantsDrawer
        isOpen={showParticipantsDrawer}
        onClose={() => setShowParticipantsDrawer(false)}
        roomCode={normalizedCode}
        roomName={room?.name || 'Interactive Auction Demo'}
        isDemo={isDemo}
        isSinglePlayer={isSinglePlayer}
        aiDifficulty={auction.aiDifficulty ?? room?.aiDifficulty ?? null}
        auctionStatus={auction.status}
        connectionStatus={connectionStatus}
        participants={room?.participants || []}
        currentParticipantId={currentParticipantId}
        franchises={auction.franchises}
      />

      <AuctionHowToPlayModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />

      <FeedbackModal
        isOpen={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        defaultRoomCode={normalizedCode}
        defaultGameMode={isDemo ? 'demo' : isSinglePlayer ? 'single_player' : 'multiplayer'}
      />

      <FinalAuctionSummaryModal
        isOpen={showComparisonModal}
        onClose={() => setShowComparisonModal(false)}
        roomCode={normalizedCode}
        franchises={auction.franchises}
        playersCatalog={catalogPlayers}
        userFranchiseId={userFranchiseId}
        isFinalCompleted={auction.status === 'COMPLETED'}
      />

      {/* Set Overview & Preview Modal (Synchronized with Live Auction State) */}
      {showSetsModal && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Auction Set Overview & Preview"
        >
          <div
            className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md"
            onClick={() => setShowSetsModal(false)}
          />
          <div className="relative z-10 w-full max-w-6xl game-card-elevated border-2 border-[#35C5E8]/55 shadow-[0_24px_80px_rgba(0,0,0,0.9)] overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-[#071B35] border-b border-white/15 shrink-0">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#FFC94A]" />
                <span className="font-game font-black text-xs sm:text-sm uppercase tracking-wider text-white">
                  SET OVERVIEW &amp; PREVIEW • ROOM #{normalizedCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSetsModal(false)}
                className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Close set overview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 sm:p-5 overflow-y-auto">
              <SetOverviewBrowser
                sets={liveSetOverview.sets}
                playersBySet={liveSetOverview.playersBySet}
                setO={liveSetOverview.setO}
                franchises={auction.franchises}
                mode={isDemo ? 'demo' : 'live'}
                isHost={isHost}
                isSubmittingEnter={isEnteringSet}
                enterDisabledReason={enterSetBlockedReason}
                enterButtonLabel="Enter This Set"
                initialSelectedSetCode={setsModalInitialCode}
                onEnterSet={handleEnterSet}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
