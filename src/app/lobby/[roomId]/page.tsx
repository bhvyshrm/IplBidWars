'use client';

import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { RoomSettingsModal } from '@/components/lobby/RoomSettingsModal';
import { PreAuctionRulesScreen } from '@/components/lobby/PreAuctionRulesScreen';
import { HostPreAuctionPanel } from '@/components/lobby/HostPreAuctionPanel';
import { MultiplayerAiFillPanel } from '@/components/lobby/MultiplayerAiFillPanel';
import { SetOverviewBrowser } from '@/components/sets/SetOverviewBrowser';
import { FRANCHISE_CATALOG, getFranchiseById, type FranchiseMetadata } from '@/lib/franchises';
import { isRulesVersionCurrent } from '@/lib/auction-rules';
import { useAudio } from '@/context/AudioContext';
import { fetchSetsOverviewApi } from '@/lib/api/sets-client';
import type {
  SetOUnsoldSummary,
  SetOverviewPlayer,
  SetOverviewSummary,
} from '@/lib/set-overview';
import {
  acknowledgeRulesApi,
  configureRoomAiFillApi,
  fetchRoomApi,
  fetchSocketTokenApi,
  isSanitizedRoomPreview,
  joinRoomApi,
  leaveRoomApi,
  removeParticipantApi,
  selectFranchiseApi,
  startAuctionApi,
  toggleReadyApi,
  updateRoomSettingsApi,
  type SanitizedRoomPreview,
} from '@/lib/api/rooms-client';
import { saveAuctionLaunchContext } from '@/lib/room-store';
import { useRoomSocket } from '@/lib/realtime/use-room-socket';
import type { PublicParticipant, PublicRoomSnapshot } from '@/lib/services/room-service';
import type {
  ConfigureAiFillInput,
  UpdateRoomSettingsInput,
} from '@/lib/validation/rooms';
import {
  Bot,
  Users,
  Copy,
  Link2,
  Check,
  Shield,
  Crown,
  ChevronRight,
  ArrowLeft,
  Clock,
  Coins,
  TrendingUp,
  Lock,
  RefreshCw,
  AlertCircle,
  Sliders,
  UserX,
  Wifi,
  Loader2,
  LogOut,
  ArrowRight,
  Layers,
  BookOpen,
  CheckCircle2,
} from 'lucide-react';

function WaitingLobbyContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = ((params?.roomId as string) || '').toUpperCase().replace(/^#/, '');

  const { playSound, unlockAudio } = useAudio();

  const [room, setRoom] = useState<PublicRoomSnapshot | SanitizedRoomPreview | null>(null);
  const [currentParticipantId, setCurrentParticipantId] = useState<string | null>(null);
  const [socketToken, setSocketToken] = useState<string | null>(null);
  const [eligiblePlayerCount, setEligiblePlayerCount] = useState<number | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [wasRemoved, setWasRemoved] = useState(false);

  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const seenParticipantIdsRef = useRef<Set<string> | null>(null);
  const explicitTab = searchParams?.get('tab');
  const [activeTab, setActiveTab] = useState<'lobby' | 'franchises' | 'rules' | 'sets'>(
    explicitTab === 'franchises'
      ? 'franchises'
      : explicitTab === 'rules'
      ? 'rules'
      : explicitTab === 'sets'
      ? 'sets'
      : 'lobby'
  );
  const [hasViewedSets, setHasViewedSets] = useState<boolean>(
    explicitTab === 'sets' || explicitTab === 'rules'
  );

  useEffect(() => {
    if (activeTab === 'sets') {
      setHasViewedSets(true);
    }
  }, [activeTab]);

  // Set Overview & Preview state (read-only DB catalog)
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
  const [setsLoadError, setSetsLoadError] = useState<string | null>(null);

  // Action loading states
  const [pendingFranchiseId, setPendingFranchiseId] = useState<string | null>(null);
  const [isAcknowledgingRules, setIsAcknowledgingRules] = useState(false);
  const [isTogglingReady, setIsTogglingReady] = useState(false);
  const [isStartingAuction, setIsStartingAuction] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [isConfiguringAi, setIsConfiguringAi] = useState(false);

  // Modals
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [confirmRemoveParticipant, setConfirmRemoveParticipant] =
    useState<PublicParticipant | null>(null);

  // Direct link join state (when user visits /lobby/[code] without an active cookie)
  const [directJoinName, setDirectJoinName] = useState('');
  const [isDirectJoining, setIsDirectJoining] = useState(false);

  const loadRoom = useCallback(async () => {
    if (!roomCode) {
      setLoadError('Invalid room code.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchRoomApi(roomCode);
      setRoom(data.room);
      setCurrentParticipantId(data.currentParticipantId);
      setSocketToken(data.socketToken);
      if (isSanitizedRoomPreview(data.room) || data.requiresAuth) {
        return;
      }
      if (typeof data.eligiblePlayerCount === 'number') {
        setEligiblePlayerCount(data.eligiblePlayerCount);
      }

      const me = data.currentParticipantId
        ? data.room.participants.find((p) => p.id === data.currentParticipantId)
        : undefined;
      const meCanEnterAuction = Boolean(
        me &&
          me.selectedFranchise &&
          me.rulesAcknowledged &&
          isRulesVersionCurrent(me.acknowledgedRulesVersion, data.room.rulesVersion)
      );

      if (data.room.status !== 'waiting' && me && meCanEnterAuction) {
        saveAuctionLaunchContext(data.room, data.currentParticipantId);
        router.replace(`/auction/${data.room.code}`);
      } else if (data.room.status !== 'waiting' && me && !meCanEnterAuction) {
        if (!me.selectedFranchise) {
          setActiveTab('franchises');
          setActionError('You must select a franchise before entering the auction.');
        } else {
          setActiveTab('rules');
          setActionError(
            'You must read and acknowledge the current auction rules before entering the auction arena.'
          );
        }
      } else if (!explicitTab && me) {
        if (!me.selectedFranchise) {
          setActiveTab('franchises');
        }
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load lobby.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [roomCode, router, explicitTab]);

  useEffect(() => {
    loadRoom();
  }, [loadRoom]);

  const loadLobbySets = useCallback(async () => {
    if (!roomCode || !currentParticipantId) return;
    setIsLoadingSets(true);
    setSetsLoadError(null);
    try {
      const res = await fetchSetsOverviewApi(roomCode, true);
      setSetsOverview(res.sets);
      setPlayersBySet(res.playersBySet ?? {});
      setSetOOverview(res.setO);
    } catch (err) {
      setSetsLoadError(
        err instanceof Error ? err.message : 'Unable to load auction sets.'
      );
    } finally {
      setIsLoadingSets(false);
    }
  }, [roomCode, currentParticipantId]);

  useEffect(() => {
    if (!currentParticipantId) return;
    loadLobbySets();
  }, [currentParticipantId, loadLobbySets]);

  const refreshSocketToken = useCallback(async () => {
    try {
      const data = await fetchSocketTokenApi(roomCode);
      setSocketToken(data.socketToken);
      return data.socketToken;
    } catch {
      return null;
    }
  }, [roomCode]);

  const handleRoomStarting = useCallback(
    (redirectUrl: string, updatedRoom: PublicRoomSnapshot) => {
      const me = updatedRoom.participants.find(
        (p) => p.id === currentParticipantId
      );
      const canEnter = Boolean(
        me &&
          me.selectedFranchise &&
          me.rulesAcknowledged &&
          isRulesVersionCurrent(me.acknowledgedRulesVersion, updatedRoom.rulesVersion)
      );
      if (!canEnter) {
        setActiveTab(me && !me.selectedFranchise ? 'franchises' : 'rules');
        setActionError(
          'Please acknowledge the current auction rules before entering the auction arena.'
        );
        setIsStartingAuction(false);
        return;
      }
      saveAuctionLaunchContext(updatedRoom, currentParticipantId);
      router.push(redirectUrl);
    },
    [currentParticipantId, router]
  );

  const {
    connectionStatus,
    emitSelectFranchise,
    emitToggleReady,
    emitAcknowledgeRules,
    emitUpdateSettings,
    emitRemoveParticipant,
    emitStartAuction,
  } = useRoomSocket({
    roomCode,
    currentParticipantId,
    socketToken,
    onRoomSnapshot: useCallback((snapshot: PublicRoomSnapshot) => {
      setRoom(snapshot);
    }, []),
    onRemoved: useCallback(() => {
      playSound('error');
      setWasRemoved(true);
      setCurrentParticipantId(null);
      setSocketToken(null);
    }, [playSound]),
    onStarting: handleRoomStarting,
    onServerError: useCallback(
      (msg: string) => {
        playSound('error');
        setActionError(msg);
      },
      [playSound]
    ),
    onSettingsUpdated: useCallback(() => {
      setNoticeMessage('Room settings were updated by the host.');
      setTimeout(() => setNoticeMessage(null), 4000);
    }, []),
    refreshSocketToken,
  });

  // Live HTTP sync polling fallback whenever Socket.IO is unavailable (e.g., Vercel HTTP-only deployments)
  useEffect(() => {
    if (!roomCode || !currentParticipantId || wasRemoved) return;
    if (connectionStatus === 'connected') return;

    let cancelled = false;
    let inFlight = false;

    const pollLobby = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const data = await fetchRoomApi(roomCode);
        if (cancelled) return;
        if (isSanitizedRoomPreview(data.room) || data.requiresAuth) {
          setWasRemoved(true);
          setCurrentParticipantId(null);
          setSocketToken(null);
          return;
        }
        setRoom(data.room);
        if (typeof data.eligiblePlayerCount === 'number') {
          setEligiblePlayerCount(data.eligiblePlayerCount);
        }
        const stillInRoom = data.room.participants.some(
          (p) => p.id === currentParticipantId
        );
        if (!stillInRoom) {
          setWasRemoved(true);
          setCurrentParticipantId(null);
          setSocketToken(null);
          return;
        }
        if (data.room.status !== 'waiting') {
          handleRoomStarting(`/auction/${data.room.code}`, data.room);
        }
      } catch {
        // Silent retry on next interval
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(pollLobby, 1500);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [roomCode, currentParticipantId, connectionStatus, wasRemoved, handleRoomStarting]);

  // Play ROOM_JOINED once whenever a genuinely new participant joins (Socket.IO or HTTP polling)
  useEffect(() => {
    if (!room || isSanitizedRoomPreview(room)) return;
    const currentIds = new Set(room.participants.map((p) => p.id));
    if (seenParticipantIdsRef.current === null) {
      seenParticipantIdsRef.current = currentIds;
      return;
    }
    let hasNewJoin = false;
    for (const id of currentIds) {
      if (!seenParticipantIdsRef.current.has(id) && id !== currentParticipantId) {
        hasNewJoin = true;
        break;
      }
    }
    seenParticipantIdsRef.current = currentIds;
    if (hasNewJoin) {
      playSound('room-joined');
    }
  }, [room, currentParticipantId, playSound]);

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#101C32] text-white select-none">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 text-[#B8F34A] animate-spin" />
          <span className="font-game text-sm uppercase tracking-wider text-white/80">
            CONNECTING TO LOBBY #{roomCode}...
          </span>
        </div>
      </div>
    );
  }

  // Room not found / load failure state
  if (loadError || !room) {
    return (
      <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white select-none">
        <StadiumIllustration showCrowd={true} showPitch={true} />
        <TopNavigation showDemoBadge={false} />
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
          <div className="game-card-elevated max-w-md w-full p-7 text-center border-2 border-[#FF5D68]/50">
            <AlertCircle className="w-12 h-12 text-[#FF5D68] mx-auto mb-3" />
            <h1 className="font-display text-3xl uppercase tracking-wide mb-2">
              LOBBY UNAVAILABLE
            </h1>
            <p className="text-xs sm:text-sm text-white/70 mb-6">
              {loadError || `Room #${roomCode} could not be found.`}
            </p>
            <Link
              href="/rooms"
              className="arcade-btn arcade-btn-green w-full py-3 text-sm flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4 text-[#071B35]" />
              <span>RETURN TO ROOMS</span>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // Removed by host state
  if (wasRemoved) {
    return (
      <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white select-none">
        <StadiumIllustration showCrowd={true} showPitch={true} />
        <TopNavigation showDemoBadge={false} />
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
          <div className="game-card-elevated max-w-md w-full p-7 text-center border-2 border-[#FF8138]/60">
            <UserX className="w-12 h-12 text-[#FF8138] mx-auto mb-3" />
            <h1 className="font-display text-3xl uppercase tracking-wide mb-2">
              REMOVED FROM LOBBY
            </h1>
            <p className="text-xs sm:text-sm text-white/70 mb-6">
              You have been removed from <strong className="text-white">{isSanitizedRoomPreview(room) ? `Room #${room.code}` : room.name}</strong> by the room host.
            </p>
            <Link
              href="/rooms"
              className="arcade-btn arcade-btn-green w-full py-3 text-sm flex items-center justify-center gap-2"
            >
              <span>FIND OR CREATE ANOTHER ROOM</span>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // Direct visitor without active session for this room -> Join Gate
  const isPreview = isSanitizedRoomPreview(room);
  const currentParticipant = !isPreview
    ? room.participants.find((p) => p.id === currentParticipantId)
    : undefined;

  if (!currentParticipant || isPreview) {
    const participantCount = isPreview
      ? room.participantCount
      : room.participants.length;
    const humanCount = isPreview
      ? room.humanParticipantCount ?? participantCount
      : room.participants.filter((p) => !p.isAi).length;
    const previewAiCount = isPreview
      ? room.aiOpponentCount ?? 0
      : room.participants.filter((p) => p.isAi).length;
    const isJoinBlocked =
      room.status !== 'waiting' ||
      humanCount >= room.maxParticipants;

    const handleDirectJoin = async (e: React.FormEvent) => {
      e.preventDefault();
      if (isDirectJoining) return;
      unlockAudio();
      setActionError(null);

      if (directJoinName.trim().length < 2) {
        playSound('error');
        setActionError('Manager name must be at least 2 characters.');
        return;
      }

      setIsDirectJoining(true);
      try {
        const res = await joinRoomApi({
          code: room.code,
          displayName: directJoinName.trim(),
        });
        playSound('room-joined');
        setRoom(res.room);
        setCurrentParticipantId(res.currentParticipantId);
        setSocketToken(res.socketToken);
        const me = res.room.participants.find(
          (p) => p.id === res.currentParticipantId
        );
        if (me && !me.selectedFranchise) {
          setActiveTab('franchises');
        }
      } catch (err) {
        playSound('error');
        setActionError(
          err instanceof Error ? err.message : 'Unable to join this lobby.'
        );
      } finally {
        setIsDirectJoining(false);
      }
    };

    return (
      <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white select-none">
        <StadiumIllustration showCrowd={true} showPitch={true} />
        <TopNavigation showDemoBadge={false} />
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
          <div className="game-card-elevated max-w-md w-full p-6 sm:p-8 border-2 border-[#35C5E8]/50">
            <span className="font-game text-xs font-black text-[#35C5E8] uppercase tracking-wider block mb-1">
              INVITATION CODE #{room.code}
            </span>
            <h1 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide mb-1">
              {isPreview ? 'MULTIPLAYER AUCTION LOBBY' : room.name}
            </h1>
            <p className="text-xs text-white/70 mb-5">
              {previewAiCount > 0
                ? `${humanCount} human${humanCount === 1 ? '' : 's'} + ${previewAiCount} AI (${room.maxParticipants} max — joining replaces an AI team)`
                : `${participantCount}/${room.maxParticipants} managers currently in lobby`}
              {!isPreview ? ` • Purse ₹${room.purse} Cr` : ''}
            </p>

            {actionError && (
              <div className="mb-4 p-3 rounded-xl bg-[#FF5D68]/20 border border-[#FF5D68]/50 text-[#FF5D68] text-xs font-game font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            {isJoinBlocked ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#FF8138]/15 border border-[#FF8138]/40 text-xs font-game text-[#FF8138]">
                  {room.status !== 'waiting'
                    ? 'This auction has already started and is closed to new participants.'
                    : 'This room has reached maximum capacity.'}
                </div>
                <Link
                  href="/rooms"
                  className="arcade-btn arcade-btn-dark w-full py-3 text-xs flex items-center justify-center gap-2"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>BACK TO ROOMS</span>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleDirectJoin} className="space-y-4">
                <div>
                  <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5">
                    ENTER YOUR MANAGER NAME TO JOIN
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={30}
                    value={directJoinName}
                    onChange={(e) => setDirectJoinName(e.target.value)}
                    placeholder="e.g. CricketStrategist"
                    className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-4 py-2.5 font-game font-bold text-white text-sm focus:border-[#35C5E8] outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isDirectJoining}
                  className="arcade-btn arcade-btn-green w-full py-3.5 text-sm flex items-center justify-center gap-2"
                >
                  {isDirectJoining ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-[#071B35]" />
                  )}
                  <span>{isDirectJoining ? 'JOINING...' : 'JOIN LOBBY NOW'}</span>
                </button>
              </form>
            )}
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // Derived lobby state
  const isHost = currentParticipant.isHost;
  const isUserReady = currentParticipant.isReady;
  const hasAcknowledgedRules =
    currentParticipant.rulesAcknowledged &&
    isRulesVersionCurrent(
      currentParticipant.acknowledgedRulesVersion,
      room.rulesVersion
    );
  const userFranchise = getFranchiseById(currentParticipant.selectedFranchise);
  const hostParticipant = room.participants.find((p) => p.isHost);

  const readyCount = room.participants.filter((p) => p.isReady).length;
  const acknowledgedCount = room.participants.filter(
    (p) =>
      p.rulesAcknowledged &&
      isRulesVersionCurrent(p.acknowledgedRulesVersion, room.rulesVersion)
  ).length;
  const totalCount = room.participants.length;
  const missingFranchiseNames = room.participants
    .filter((p) => !p.selectedFranchise)
    .map((p) => p.displayName);
  const pendingRulesNames = room.participants
    .filter(
      (p) =>
        !p.rulesAcknowledged ||
        !isRulesVersionCurrent(p.acknowledgedRulesVersion, room.rulesVersion)
    )
    .map((p) => p.displayName);
  const pendingReadyNames = room.participants
    .filter((p) => !p.isReady)
    .map((p) => p.displayName);
  const allHaveFranchise = missingFranchiseNames.length === 0;
  const uniqueFranchises =
    new Set(room.participants.map((p) => p.selectedFranchise).filter(Boolean))
      .size === totalCount;
  const allAcknowledged = totalCount > 0 && acknowledgedCount === totalCount;
  const allReady = totalCount > 0 && readyCount === totalCount;
  const hasEligiblePlayers =
    eligiblePlayerCount === null || eligiblePlayerCount > 0;
  const canStartAuction =
    isHost &&
    room.status === 'waiting' &&
    totalCount >= 2 &&
    allHaveFranchise &&
    uniqueFranchises &&
    allAcknowledged &&
    allReady &&
    hasEligiblePlayers;

  let startDisabledReason: string | null = null;
  if (eligiblePlayerCount === 0) {
    startDisabledReason =
      'Cannot start: no eligible players are available in the player pool.';
  } else if (totalCount < 2) {
    startDisabledReason = 'Requires at least 2 participants in the lobby';
  } else if (!allHaveFranchise) {
    startDisabledReason = `Franchise selection pending: ${missingFranchiseNames.join(', ')}`;
  } else if (!allAcknowledged) {
    startDisabledReason = `Rules acknowledgement pending (${acknowledgedCount}/${totalCount}): ${pendingRulesNames.join(', ')}`;
  } else if (!allReady) {
    startDisabledReason = `Waiting for ready confirmation (${readyCount}/${totalCount}): ${pendingReadyNames.join(', ')}`;
  }

  const claimedFranchiseMap = new Map<string, PublicParticipant>();
  room.participants.forEach((p) => {
    if (p.selectedFranchise) {
      claimedFranchiseMap.set(p.selectedFranchise, p);
    }
  });

  const handleHover = () => {
    playSound('button-hover');
  };

  const handleCopyCode = () => {
    playSound('button-click');
    if (typeof window !== 'undefined' && navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(room.code).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    } else {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCopyInviteLink = () => {
    playSound('button-click');
    const inviteUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/lobby/${room.code}`
        : `/lobby/${room.code}`;
    if (typeof window !== 'undefined' && navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(inviteUrl).then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      });
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleAcknowledgeRules = async (acknowledged: boolean) => {
    if (isAcknowledgingRules) return;
    unlockAudio();
    setActionError(null);
    setIsAcknowledgingRules(true);

    try {
      const ack = await emitAcknowledgeRules(acknowledged);
      if (ack) {
        if (!ack.ok) {
          playSound('error');
          setActionError(ack.error);
        } else {
          playSound('selection');
        }
      } else {
        const res = await acknowledgeRulesApi(room.code, acknowledged);
        setRoom(res.room);
        playSound('selection');
      }
    } catch (err) {
      playSound('error');
      setActionError(
        err instanceof Error
          ? err.message
          : 'Failed to save rules acknowledgement.'
      );
    } finally {
      setIsAcknowledgingRules(false);
    }
  };

  const handleToggleReady = async () => {
    if (isTogglingReady) return;
    unlockAudio();
    setActionError(null);

    if (!currentParticipant.selectedFranchise && !isUserReady) {
      playSound('error');
      setActionError('Select a franchise before marking yourself ready.');
      setActiveTab('franchises');
      return;
    }

    if (!hasAcknowledgedRules && !isUserReady) {
      playSound('error');
      setActionError(
        'Please read and acknowledge the Auction Rules before marking ready.'
      );
      setActiveTab('rules');
      return;
    }

    setIsTogglingReady(true);
    try {
      const nextReady = !isUserReady;
      const ack = await emitToggleReady(nextReady);
      if (ack) {
        if (!ack.ok) {
          playSound('error');
          setActionError(ack.error);
        } else {
          playSound(nextReady ? 'ready-check' : 'button-click');
        }
      } else {
        const res = await toggleReadyApi(room.code, nextReady);
        setRoom(res.room);
        playSound(nextReady ? 'ready-check' : 'button-click');
      }
    } catch (err) {
      playSound('error');
      setActionError(
        err instanceof Error ? err.message : 'Failed to update ready status.'
      );
    } finally {
      setIsTogglingReady(false);
    }
  };

  const handleSelectFranchise = async (franchise: FranchiseMetadata) => {
    if (pendingFranchiseId) return;
    const existingClaim = claimedFranchiseMap.get(franchise.id);
    if (
      existingClaim &&
      existingClaim.id !== currentParticipant.id &&
      !existingClaim.isAi
    ) {
      playSound('error');
      setActionError(
        `${franchise.name} is already claimed by ${existingClaim.displayName}.`
      );
      return;
    }

    unlockAudio();
    setActionError(null);
    setPendingFranchiseId(franchise.id);

    try {
      const ack = await emitSelectFranchise(franchise.id);
      if (ack) {
        if (!ack.ok) {
          playSound('error');
          setActionError(ack.error);
          return;
        }
        playSound('selection');
        setActiveTab('lobby');
      } else {
        const res = await selectFranchiseApi(room.code, franchise.id);
        setRoom(res.room);
        playSound('selection');
        setActiveTab('lobby');
      }
    } catch (err) {
      playSound('error');
      setActionError(
        err instanceof Error ? err.message : 'Unable to select franchise.'
      );
    } finally {
      setPendingFranchiseId(null);
    }
  };

  const handleConfigureAiFill = async (payload: ConfigureAiFillInput) => {
    if (!isHost || isConfiguringAi) return;
    unlockAudio();
    setActionError(null);
    setIsConfiguringAi(true);
    try {
      const res = await configureRoomAiFillApi(room.code, payload);
      setRoom(res.room);
      playSound('selection');
    } catch (err) {
      playSound('error');
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to update Computer (AI) teams.'
      );
    } finally {
      setIsConfiguringAi(false);
    }
  };

  const handleSaveSettings = async (updates: UpdateRoomSettingsInput) => {
    setIsSavingSettings(true);
    setActionError(null);
    try {
      const ack = await emitUpdateSettings(updates);
      if (ack) {
        if (!ack.ok) {
          playSound('error');
          throw new Error(ack.error);
        }
      } else {
        const res = await updateRoomSettingsApi(room.code, updates);
        setRoom(res.room);
      }
      playSound('selection');
      setShowSettingsModal(false);
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!confirmRemoveParticipant || removingId) return;
    setRemovingId(confirmRemoveParticipant.id);
    setActionError(null);

    try {
      const ack = await emitRemoveParticipant(confirmRemoveParticipant.id);
      if (ack) {
        if (!ack.ok) {
          playSound('error');
          setActionError(ack.error);
        } else {
          playSound('button-click');
        }
      } else {
        const res = await removeParticipantApi(
          room.code,
          confirmRemoveParticipant.id
        );
        setRoom(res.room);
        playSound('button-click');
      }
      setConfirmRemoveParticipant(null);
    } catch (err) {
      playSound('error');
      setActionError(
        err instanceof Error ? err.message : 'Unable to remove participant.'
      );
    } finally {
      setRemovingId(null);
    }
  };

  const handleLeaveConfirmed = async () => {
    if (isLeaving) return;
    setIsLeaving(true);
    try {
      await leaveRoomApi(room.code);
      playSound('button-click');
      router.push('/rooms');
    } catch (err) {
      playSound('error');
      setActionError(
        err instanceof Error ? err.message : 'Unable to leave room.'
      );
      setIsLeaving(false);
      setShowLeaveModal(false);
    }
  };

  const handleStartAuction = async (initialSetCode?: string) => {
    if (!canStartAuction || isStartingAuction) {
      playSound('error');
      return;
    }

    unlockAudio();
    setActionError(null);
    setIsStartingAuction(true);

    try {
      const ack = await emitStartAuction(initialSetCode, true);
      if (ack) {
        if (!ack.ok) {
          if (ack.code === 'ROOM_ALREADY_STARTED') {
            const latest = await fetchRoomApi(room.code);
            if (!isSanitizedRoomPreview(latest.room) && latest.room.status === 'starting') {
              handleRoomStarting(`/auction/${latest.room.code}`, latest.room);
              return;
            }
          }
          playSound('error');
          setActionError(ack.error);
          setIsStartingAuction(false);
          return;
        }
        handleRoomStarting(ack.redirectUrl || `/auction/${room.code}`, ack.room);
      } else {
        const res = await startAuctionApi(room.code, initialSetCode, true);
        handleRoomStarting(res.redirectUrl, res.room);
      }
    } catch (err) {
      const errCode = (err as { code?: string })?.code;
      if (errCode === 'ROOM_ALREADY_STARTED') {
        try {
          const latest = await fetchRoomApi(room.code);
          if (!isSanitizedRoomPreview(latest.room) && latest.room.status === 'starting') {
            handleRoomStarting(`/auction/${latest.room.code}`, latest.room);
            return;
          }
        } catch {
          // fall through to show error
        }
      }
      playSound('error');
      setActionError(
        err instanceof Error ? err.message : 'Failed to start auction.'
      );
      setIsStartingAuction(false);
    }
  };

  const connectionBadge = {
    connected: {
      label: 'LIVE SYNC CONNECTED',
      color: 'bg-[#B8F34A]/15 border-[#B8F34A]/40 text-[#B8F34A]',
      icon: <Wifi className="w-3.5 h-3.5" />,
    },
    connecting: {
      label: 'CONNECTING...',
      color: 'bg-[#35C5E8]/15 border-[#35C5E8]/40 text-[#35C5E8]',
      icon: <RefreshCw className="w-3.5 h-3.5 animate-spin" />,
    },
    reconnecting: {
      label: 'LIVE HTTP SYNC',
      color: 'bg-[#35C5E8]/15 border-[#35C5E8]/40 text-[#35C5E8]',
      icon: <Wifi className="w-3.5 h-3.5" />,
    },
    disconnected: {
      label: 'LIVE HTTP SYNC',
      color: 'bg-[#35C5E8]/15 border-[#35C5E8]/40 text-[#35C5E8]',
      icon: <Wifi className="w-3.5 h-3.5" />,
    },
  }[connectionStatus];

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white select-none">
      <StadiumIllustration showCrowd={true} showPitch={true} />

      <TopNavigation showDemoBadge={false} />

      <main className="relative z-10 flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 w-full space-y-6 sm:space-y-7">
        {/* Top Bar: Leave Lobby + Connection Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              playSound('modal-open');
              setShowLeaveModal(true);
            }}
            onMouseEnter={handleHover}
            className="inline-flex items-center gap-2 text-xs font-game font-bold text-white/75 hover:text-[#FF5D68] transition-colors py-2 px-3.5 rounded-xl bg-[#071B35]/75 border border-white/12 w-fit cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>LEAVE LOBBY</span>
          </button>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-[11px] font-game font-bold ${connectionBadge.color}`}
            >
              {connectionBadge.icon}
              <span>{connectionBadge.label}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                loadRoom();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#071B35]/75 border border-white/12 text-[11px] font-game text-white/70 hover:text-white cursor-pointer"
              title="Refresh lobby state"
            >
              <RefreshCw className="w-3 h-3" />
              <span>SYNC</span>
            </button>
          </div>
        </div>

        {/* Error / Notice Banners */}
        {actionError && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-[#FF5D68]/20 border border-[#FF5D68]/50 text-[#FF5D68] text-xs sm:text-sm font-game font-bold flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-[11px] uppercase font-mono underline hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {noticeMessage && (
          <div className="p-3.5 rounded-2xl bg-[#35C5E8]/15 border border-[#35C5E8]/40 text-[#35C5E8] text-xs font-game font-bold flex items-center gap-2.5">
            <Sliders className="w-4 h-4 shrink-0" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {/* HERO BANNER */}
        <div className="game-card-elevated p-6 sm:p-8 lg:p-9 border border-[#B8F34A]/35 shadow-[0_20px_70px_rgba(0,0,0,0.75)] relative overflow-hidden">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2.5 min-w-0 flex-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="px-3 py-1 rounded-full text-[11px] font-game font-bold bg-[#B8F34A]/15 text-[#B8F34A] border border-[#B8F34A]/35 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-pulse" />
                  <span>MULTIPLAYER LOBBY OPEN</span>
                </span>
                <span className="text-xs font-game font-bold text-[#35C5E8]">
                  {readyCount}/{totalCount} Ready
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl text-white uppercase tracking-wide leading-tight break-words">
                {room.name}
              </h1>

              <div className="flex items-center gap-3 pt-1 text-xs font-game text-white/65 flex-wrap">
                <span className="flex items-center gap-1.5 bg-[#071B35]/70 px-3 py-1.5 rounded-lg border border-white/8">
                  <Crown className="w-3.5 h-3.5 text-[#FFC94A]" />
                  <span>
                    Host:{' '}
                    <strong className="text-white">
                      {hostParticipant?.displayName || 'Host'}
                    </strong>
                  </span>
                </span>
                <span className="text-white/30">•</span>
                <span>
                  {totalCount}/{room.maxParticipants} Managers Joined
                </span>
              </div>
            </div>

            {/* Right: Copyable Room Code, Invite Link & Primary CTA */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <div className="bg-[#071B35]/95 border-2 border-[#35C5E8]/35 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between sm:justify-start gap-3.5">
                <div className="text-left">
                  <span className="text-[10px] font-game font-bold text-white/50 uppercase tracking-wider block leading-none mb-1">
                    INVITE CODE
                  </span>
                  <span className="font-numbers font-black text-xl sm:text-2xl text-[#FFC94A] tracking-wider leading-none">
                    #{room.code}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    onMouseEnter={handleHover}
                    className={`arcade-btn px-3 py-2 text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      copied ? 'arcade-btn-green' : 'arcade-btn-dark border-white/25'
                    }`}
                    title="Copy room code"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? 'COPIED' : 'COPY CODE'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    onMouseEnter={handleHover}
                    className={`arcade-btn px-3 py-2 text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      copiedLink
                        ? 'arcade-btn-green'
                        : 'arcade-btn-dark border-[#35C5E8]/40 text-[#35C5E8]'
                    }`}
                    title="Copy full lobby invite link"
                  >
                    {copiedLink ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedLink ? 'COPIED' : 'COPY LINK'}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  playSound('button-click');
                  if (!userFranchise) {
                    setActiveTab('franchises');
                  } else if (!hasViewedSets && !hasAcknowledgedRules) {
                    setActiveTab('sets');
                  } else {
                    setActiveTab('rules');
                  }
                }}
                onMouseEnter={handleHover}
                className={`arcade-btn py-3.5 px-5 text-xs sm:text-sm flex items-center justify-center gap-2 tracking-wider min-h-[50px] whitespace-nowrap ${
                  canStartAuction
                    ? 'arcade-btn-green cursor-pointer'
                    : 'arcade-btn-dark border-[#FFC94A]/50 text-[#FFC94A] cursor-pointer'
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>
                  {!userFranchise
                    ? 'PICK FRANCHISE'
                    : !hasAcknowledgedRules
                    ? 'VIEW SETS & RULES'
                    : canStartAuction
                    ? 'GO TO LAUNCH PANEL'
                    : 'RULES & READINESS'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>

          {/* Room Settings Pill Strip — calm secondary metadata */}
          <div className="mt-7 pt-5 border-t border-white/8 flex flex-wrap items-center justify-between gap-3.5 text-xs font-game">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <span className="px-3.5 py-1.5 rounded-xl bg-[#071B35]/60 border border-white/8 text-white/85 flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[#FFC94A]" />
                <span>Purse: <strong className="text-[#B8F34A]">₹{room.purse} Cr</strong></span>
              </span>
              <span className="px-3.5 py-1.5 rounded-xl bg-[#071B35]/60 border border-white/8 text-white/85 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#35C5E8]" />
                <span>Clock: <strong className="text-white">{room.timerSeconds}s</strong></span>
              </span>
              <span className="px-3.5 py-1.5 rounded-xl bg-[#071B35]/60 border border-white/8 text-white/85 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#FFC94A]" />
                <span>
                  Squad: <strong className="text-white">{room.minSquad}–{room.maxSquad}</strong>
                </span>
              </span>
              <span className="px-3.5 py-1.5 rounded-xl bg-[#071B35]/60 border border-white/8 text-white/70 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#B8F34A]" />
                <span>+₹10 L (&lt;₹1 Cr) / +₹25 L (≥₹1 Cr)</span>
              </span>
            </div>

            {isHost && room.status === 'waiting' && (
              <button
                type="button"
                onClick={() => {
                  playSound('modal-open');
                  setShowSettingsModal(true);
                }}
                onMouseEnter={handleHover}
                className="arcade-btn arcade-btn-dark px-4 py-2 text-[11px] flex items-center gap-1.5 text-[#35C5E8] border-[#35C5E8]/35 hover:border-[#35C5E8]"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>EDIT SETTINGS</span>
              </button>
            )}
          </div>
        </div>

        {/* Pre-Auction Guided Flow Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
          {[
            {
              num: 1,
              label: `Username: ${currentParticipant.displayName}`,
              done: true,
              active: false,
              onClick: () => setActiveTab('lobby'),
            },
            {
              num: 2,
              label: userFranchise
                ? `Team: ${userFranchise.shortName}`
                : 'Select Franchise',
              done: Boolean(userFranchise),
              active: activeTab === 'franchises',
              onClick: () => setActiveTab('franchises'),
            },
            {
              num: 3,
              label: `Participants (${totalCount})`,
              done: totalCount >= 2 && allHaveFranchise,
              active: activeTab === 'lobby',
              onClick: () => setActiveTab('lobby'),
            },
            {
              num: 4,
              label: 'Player Pool & Sets',
              done: hasViewedSets || hasAcknowledgedRules,
              active: activeTab === 'sets',
              onClick: () => setActiveTab('sets'),
            },
            {
              num: 5,
              label: hasAcknowledgedRules ? 'Rules Accepted' : 'Auction Rules',
              done: hasAcknowledgedRules,
              active: activeTab === 'rules' && !hasAcknowledgedRules,
              onClick: () => setActiveTab('rules'),
            },
            {
              num: 6,
              label: isUserReady ? 'Ready for Auction' : 'Ready & Launch',
              done: isUserReady && allReady,
              active: activeTab === 'rules' && hasAcknowledgedRules,
              onClick: () => setActiveTab('rules'),
            },
          ].map((step) => (
            <button
              key={step.num}
              type="button"
              onClick={() => {
                playSound('button-click');
                step.onClick();
              }}
              className={`px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                step.active
                  ? 'bg-[#35C5E8]/15 border-[#35C5E8] text-white'
                  : step.done
                  ? 'bg-[#B8F34A]/8 border-[#B8F34A]/35 text-white'
                  : 'bg-[#071B35]/65 border-white/10 text-white/65 hover:border-white/25'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full text-[10px] font-numbers font-black flex items-center justify-center shrink-0 ${
                  step.done
                    ? 'bg-[#B8F34A] text-[#071B35]'
                    : step.active
                    ? 'bg-[#35C5E8] text-[#071B35]'
                    : 'bg-white/10 text-white/70'
                }`}
              >
                {step.done ? <Check className="w-3 h-3 stroke-[3]" /> : step.num}
              </span>
              <span className="font-game font-bold text-[11px] truncate">
                {step.label}
              </span>
            </button>
          ))}
        </div>

        {/* Mode Navigation Tabs */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-3 border-b border-white/10 pb-4 sm:flex-wrap">
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              setActiveTab('lobby');
            }}
            onMouseEnter={handleHover}
            className={`py-3 px-4 sm:px-5 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-2 ${
              activeTab === 'lobby'
                ? 'bg-[#B8F34A] text-[#071B35] shadow-md'
                : 'text-white/65 hover:text-white bg-[#071B35]/80 border border-white/10'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span className="truncate">
              PLAYERS ({totalCount}/{room.maxParticipants})
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              setActiveTab('franchises');
            }}
            onMouseEnter={handleHover}
            className={`py-3 px-4 sm:px-5 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-2 ${
              activeTab === 'franchises'
                ? 'bg-[#35C5E8] text-[#071B35] shadow-md'
                : 'text-white/65 hover:text-white bg-[#071B35]/80 border border-white/10'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span className="truncate">
              TEAMS ({FRANCHISE_CATALOG.length - claimedFranchiseMap.size} FREE)
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              setActiveTab('rules');
            }}
            onMouseEnter={handleHover}
            data-testid="lobby-rules-tab"
            className={`py-3 px-4 sm:px-5 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-2 ${
              activeTab === 'rules'
                ? 'bg-[#FF8138] text-[#071B35] shadow-md'
                : 'text-white/65 hover:text-white bg-[#071B35]/80 border border-white/10'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="truncate">
              RULES ({acknowledgedCount}/{totalCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              setActiveTab('sets');
            }}
            onMouseEnter={handleHover}
            data-testid="lobby-sets-tab"
            className={`py-3 px-4 sm:px-5 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-2 ${
              activeTab === 'sets'
                ? 'bg-[#FFC94A] text-[#071B35] shadow-md'
                : 'text-white/65 hover:text-white bg-[#071B35]/80 border border-white/10'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span className="truncate">
              SETS ({setsOverview.length || 15})
            </span>
          </button>
        </div>

        {/* VIEW 1: LOBBY & PARTICIPANTS */}
        {activeTab === 'lobby' && (
          <div className="space-y-7">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
              {/* Left 8 Cols: AUCTION PARTICIPANTS Section (below Your Profile on mobile) */}
              <div className="order-2 lg:order-1 lg:col-span-8 space-y-5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#B8F34A] animate-pulse" />
                    <h2 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide">
                      AUCTION PARTICIPANTS
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#071B35] border border-white/12 font-numbers font-black text-xs text-[#35C5E8]">
                      {totalCount}/{room.maxParticipants}
                    </span>
                  </div>
                  {totalCount < 2 && (
                    <span className="text-xs font-game text-[#FFC94A]">
                      Share code #{room.code} to invite rivals
                    </span>
                  )}
                </div>

                {/* Host Computer (AI) Fill Controls / Guest Status Summary */}
                <MultiplayerAiFillPanel
                  room={room}
                  isHost={isHost}
                  isUpdating={isConfiguringAi}
                  onConfigure={handleConfigureAiFill}
                />

                {/* Structured Live Participant & Team Table */}
                <div className="game-card overflow-hidden border border-white/10 bg-[#071B35]/70">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-game">
                      <thead>
                        <tr className="border-b border-white/10 bg-[#051225]/90 text-[10px] uppercase tracking-wider text-white/55">
                          <th className="py-3.5 px-4">Username</th>
                          <th className="py-3.5 px-4">Selected Franchise</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4 text-right">Purse</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8">
                        {room.participants.map((p) => {
                          const pFranchise = getFranchiseById(p.selectedFranchise);
                          const pAcked =
                            p.rulesAcknowledged &&
                            isRulesVersionCurrent(
                              p.acknowledgedRulesVersion,
                              room.rulesVersion
                            );
                          return (
                            <tr key={`row-${p.id}`} className="hover:bg-white/5">
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-black text-white">
                                    {p.displayName}
                                  </span>
                                  {p.isHost && !p.isAi && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#FFC94A] text-[#071B35] text-[9px] font-black leading-none">
                                      HOST
                                    </span>
                                  )}
                                  {p.isAi && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#38BDF8]/18 border border-[#38BDF8]/45 text-[#38BDF8] text-[9px] font-black leading-none inline-flex items-center gap-0.5">
                                      <Bot className="w-2.5 h-2.5" />
                                      <span>
                                        AI{p.aiDifficulty ? ` • ${p.aiDifficulty.toUpperCase()}` : ''}
                                      </span>
                                    </span>
                                  )}
                                  {p.id === currentParticipant.id && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#B8F34A] text-[#071B35] text-[9px] font-black leading-none">
                                      YOU
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                {pFranchise ? (
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="px-2 py-0.5 rounded font-black text-[10px] border"
                                      style={{
                                        backgroundColor: pFranchise.primaryColor,
                                        borderColor: pFranchise.secondaryColor,
                                        color: pFranchise.textColor,
                                      }}
                                    >
                                      {pFranchise.shortName}
                                    </span>
                                    <span className="text-white/85 truncate max-w-[170px]">
                                      {pFranchise.name}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-[#FFC94A]/80 italic">
                                    Selecting...
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                                      p.isReady
                                        ? 'bg-[#B8F34A]/20 text-[#B8F34A]'
                                        : 'bg-[#FF8138]/20 text-[#FF8138]'
                                    }`}
                                  >
                                    {p.isReady ? 'Ready' : 'Waiting'}
                                  </span>
                                  {!pAcked && (
                                    <span className="text-[10px] text-white/50">
                                      (Rules Pending)
                                    </span>
                                  )}
                                  {!p.isOnline && (
                                    <span className="text-[10px] text-[#FF8138]">
                                      • Reconnecting
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-right font-numbers font-black text-[#B8F34A]">
                                ₹{room.purse} Cr
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Participant Cards with Franchise Identity */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                  {room.participants.map((p) => {
                    const pFranchise = getFranchiseById(p.selectedFranchise);
                    const isCurrent = p.id === currentParticipant.id;
                    const pAcked =
                      p.rulesAcknowledged &&
                      isRulesVersionCurrent(
                        p.acknowledgedRulesVersion,
                        room.rulesVersion
                      );

                    return (
                      <div
                        key={p.id}
                        className={`game-card p-5 flex flex-col justify-between border-2 transition-all relative overflow-hidden ${
                          isCurrent
                            ? 'bg-[#071B35]/95 shadow-[0_0_20px_rgba(184,243,74,0.18)]'
                            : 'bg-[#071B35]/75'
                        }`}
                        style={{
                          borderColor: pFranchise
                            ? pFranchise.primaryColor
                            : isCurrent
                            ? '#B8F34A'
                            : 'rgba(255,255,255,0.12)',
                        }}
                      >
                        {pFranchise && (
                          <div
                            className="absolute top-0 inset-x-0 h-1"
                            style={{
                              background: `linear-gradient(90deg, ${pFranchise.primaryColor}, ${pFranchise.secondaryColor})`,
                            }}
                          />
                        )}

                        <div className="flex items-start justify-between gap-2.5 mb-3 mt-0.5">
                          <div className="flex items-center gap-3 min-w-0">
                            {pFranchise ? (
                              <FranchiseBadge
                                shortName={pFranchise.shortName}
                                primaryColor={pFranchise.primaryColor}
                                secondaryColor={pFranchise.secondaryColor}
                                textColor={pFranchise.textColor}
                                size="md"
                                isActive={p.isReady}
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl flex items-center justify-center font-display text-lg text-white font-black bg-[#101C32] border-2 border-white/20 shrink-0">
                                {p.displayName.charAt(0).toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-game font-black text-sm text-white truncate max-w-[130px]">
                                  {p.displayName}
                                </span>
                                {p.isHost && !p.isAi && (
                                  <span
                                    title="Room Host"
                                    className="px-1.5 py-0.5 rounded bg-[#FFC94A] text-[#071B35] text-[9px] font-game font-bold flex items-center gap-0.5"
                                  >
                                    <Crown className="w-2.5 h-2.5" />
                                    <span>HOST</span>
                                  </span>
                                )}
                                {p.isAi && (
                                  <span
                                    title={`Computer Manager (${(p.aiDifficulty ?? 'medium').toUpperCase()})`}
                                    className="px-1.5 py-0.5 rounded bg-[#38BDF8]/18 border border-[#38BDF8]/45 text-[#38BDF8] text-[9px] font-game font-black flex items-center gap-0.5"
                                  >
                                    <Bot className="w-2.5 h-2.5" />
                                    <span>
                                      AI{p.aiDifficulty ? ` • ${p.aiDifficulty.toUpperCase()}` : ''}
                                    </span>
                                  </span>
                                )}
                                {isCurrent && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#B8F34A] text-[#071B35] text-[9px] font-game font-bold">
                                    YOU
                                  </span>
                                )}
                              </div>

                              {pFranchise ? (
                                <div className="flex items-center gap-1.5 mt-0.5 text-xs text-white/80 truncate">
                                  <span className="font-game font-bold truncate">
                                    {pFranchise.name} ({pFranchise.shortName})
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-[#FFC94A]/80 italic block mt-0.5">
                                  Picking franchise...
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            {p.isReady ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-game font-black bg-[#B8F34A]/20 text-[#B8F34A] border border-[#B8F34A]/50">
                                <Check className="w-3 h-3 stroke-[3]" />
                                <span>READY</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-game font-black bg-[#FF8138]/20 text-[#FF8138] border border-[#FF8138]/50">
                                <span>WAITING</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-[10px] font-game gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              p.isAi
                                ? 'text-[#38BDF8]'
                                : p.isOnline
                                ? 'text-[#B8F34A]'
                                : 'text-[#FFC94A]'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                p.isAi
                                  ? 'bg-[#38BDF8]'
                                  : p.isOnline
                                  ? 'bg-[#B8F34A] animate-pulse'
                                  : 'bg-[#FFC94A]'
                              }`}
                            />
                            <span>
                              {p.isAi
                                ? 'CPU AUTO-READY'
                                : p.isOnline
                                ? 'ONLINE'
                                : 'DISCONNECTED (CAN RECONNECT)'}
                            </span>
                          </span>

                          <div className="flex items-center gap-2">
                            <span className="font-numbers font-black text-[#B8F34A]">
                              ₹{room.purse} Cr
                            </span>
                            <span
                              className={
                                pAcked ? 'text-[#35C5E8]' : 'text-white/45'
                              }
                            >
                              {pAcked ? 'Rules ✓' : 'Rules Pending'}
                            </span>
                          </div>

                          {isHost && !p.isHost && room.status === 'waiting' && (
                            <button
                              type="button"
                              onClick={() => {
                                playSound('modal-open');
                                setConfirmRemoveParticipant(p);
                              }}
                              className="inline-flex items-center gap-1 text-[#FF5D68] hover:text-white transition-colors cursor-pointer"
                            >
                              <UserX className="w-3 h-3" />
                              <span>REMOVE</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Open Slots — compact invite cards instead of stacking up to 9 empty boxes */}
                  {(() => {
                    const openCount = Math.max(0, room.maxParticipants - totalCount);
                    const aiCount = room.participants.filter((p) => p.isAi).length;
                    if (openCount === 0 && aiCount === 0) return null;
                    return (
                      <div className="game-card p-5 border border-dashed border-white/15 bg-[#071B35]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:col-span-2">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                            <Users className="w-5 h-5 text-white/35" />
                          </div>
                          <div>
                            <span className="font-game font-black text-xs text-white/75 uppercase block">
                              {openCount > 0
                                ? `${openCount} ${openCount === 1 ? 'OPEN SLOT' : 'OPEN SLOTS'} REMAINING`
                                : `${aiCount} AI ${aiCount === 1 ? 'SLOT' : 'SLOTS'} OPEN FOR FRIENDS`}
                            </span>
                            <span className="text-[11px] font-game text-white/45 block mt-0.5">
                              {openCount > 0 ? (
                                <>
                                  Share invite code <strong className="text-[#FFC94A] font-numbers">#{room.code}</strong> or fill remaining teams with Computer (AI).
                                </>
                              ) : (
                                <>
                                  Share <strong className="text-[#FFC94A] font-numbers">#{room.code}</strong> — invited friends automatically replace an AI bot.
                                </>
                              )}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyInviteLink}
                          className="arcade-btn arcade-btn-dark px-4 py-2 text-xs text-[#35C5E8] border-[#35C5E8]/35 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                          <span>{copiedLink ? 'LINK COPIED' : 'COPY INVITE'}</span>
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Right 4 Cols: Current User Control Console (shown first on mobile for quick action) */}
              <div className="order-1 lg:order-2 lg:col-span-4 space-y-6">
                <div
                  className="game-card-elevated p-6 border-2 shadow-[0_10px_40px_rgba(0,0,0,0.45)]"
                  style={{
                    borderColor: userFranchise
                      ? userFranchise.primaryColor
                      : '#B8F34A',
                  }}
                >
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-[10px] font-game font-black uppercase text-[#B8F34A] tracking-wider">
                      YOUR PROFILE: {currentParticipant.displayName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playSound('button-click');
                        setActiveTab('franchises');
                      }}
                      onMouseEnter={handleHover}
                      className="text-xs font-game font-bold text-[#35C5E8] hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>{userFranchise ? 'Change Team' : 'Select Team'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {userFranchise ? (
                    <div
                      className="flex items-center gap-3.5 mb-4 bg-[#071B35] p-3 rounded-2xl border-2"
                      style={{ borderColor: userFranchise.secondaryColor }}
                    >
                      <FranchiseBadge
                        shortName={userFranchise.shortName}
                        primaryColor={userFranchise.primaryColor}
                        secondaryColor={userFranchise.secondaryColor}
                        textColor={userFranchise.textColor}
                        size="md"
                        isActive={true}
                      />
                      <div className="min-w-0">
                        <h3 className="font-game font-black text-sm text-white uppercase truncate">
                          {userFranchise.name}
                        </h3>
                        <p className="text-[11px] text-white/70">
                          Starting Purse:{' '}
                          <strong className="text-[#B8F34A] font-numbers font-bold">
                            ₹{room.purse} Cr
                          </strong>
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="mb-4 bg-[#071B35] p-4 rounded-2xl border border-dashed border-[#FFC94A]/50 text-center">
                      <p className="font-game text-xs font-bold text-[#FFC94A] mb-2">
                        No franchise selected yet
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          playSound('button-click');
                          setActiveTab('franchises');
                        }}
                        className="arcade-btn arcade-btn-dark px-4 py-1.5 text-xs text-[#35C5E8] border-[#35C5E8]/40"
                      >
                        SELECT YOUR FRANCHISE
                      </button>
                    </div>
                  )}

                  {/* Step 4 & 5: Player Sets & Mandatory Rules Gate */}
                  <div className="mb-4 p-3 rounded-2xl bg-[#071B35] border border-white/15 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-game">
                      {hasAcknowledgedRules ? (
                        <CheckCircle2 className="w-4 h-4 text-[#B8F34A] shrink-0" />
                      ) : (
                        <BookOpen className="w-4 h-4 text-[#FF8138] shrink-0" />
                      )}
                      <div>
                        <span className="font-bold text-white block leading-tight">
                          {hasAcknowledgedRules
                            ? 'Auction Rules Acknowledged'
                            : 'Rules Acknowledgement Required'}
                        </span>
                        <span className="text-[10px] text-white/55">
                          {acknowledgedCount}/{totalCount} participants acknowledged
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playSound('button-click');
                        setActiveTab('rules');
                      }}
                      className="arcade-btn arcade-btn-dark px-3 py-1.5 text-[11px] text-[#FFC94A] border-[#FFC94A]/40 shrink-0"
                    >
                      {hasAcknowledgedRules ? 'View' : 'Read Rules'}
                    </button>
                  </div>

                  {!userFranchise ? (
                    <button
                      type="button"
                      onClick={() => {
                        playSound('button-click');
                        setActiveTab('franchises');
                      }}
                      className="arcade-btn arcade-btn-green w-full py-3.5 text-xs sm:text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>STEP 2: SELECT FRANCHISE</span>
                      <ArrowRight className="w-4 h-4 text-[#071B35]" />
                    </button>
                  ) : !hasAcknowledgedRules ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          playSound('button-click');
                          setActiveTab(hasViewedSets ? 'rules' : 'sets');
                        }}
                        className="arcade-btn arcade-btn-green w-full py-3.5 text-xs sm:text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>
                          {hasViewedSets
                            ? 'NEXT: READ AUCTION RULES'
                            : 'NEXT: VIEW PLAYER POOL & SETS'}
                        </span>
                        <ArrowRight className="w-4 h-4 text-[#071B35]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playSound('button-click');
                          setActiveTab('rules');
                        }}
                        className="arcade-btn arcade-btn-dark w-full py-2.5 text-xs font-bold uppercase tracking-wider text-[#FFC94A] border-[#FFC94A]/40 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>GO TO AUCTION RULES SCREEN</span>
                      </button>
                      <p className="text-[10px] text-center font-game text-[#FF8138]">
                        Complete Player Sets preview &amp; Rules acknowledgement before marking Ready.
                      </p>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isTogglingReady}
                        onClick={handleToggleReady}
                        onMouseEnter={handleHover}
                        className={`arcade-btn w-full min-h-[54px] py-4 text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50 disabled:cursor-not-allowed ${
                          isUserReady
                            ? 'bg-[#FF8138]/12 border-2 border-[#FF8138]/60 text-[#FFC09A] hover:border-[#FF8138] shadow-none'
                            : 'arcade-btn-green'
                        }`}
                      >
                        {isTogglingReady ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : isUserReady ? (
                          <span>NOT READY (EDIT SELECTION)</span>
                        ) : (
                          <>
                            <Check className="w-4 h-4 stroke-[3]" />
                            <span>READY FOR AUCTION</span>
                          </>
                        )}
                      </button>

                      {isUserReady && (
                        <p className="text-xs text-center font-game text-[#B8F34A] mt-3">
                          ✓ You are locked in and ready for the hammer!
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* Tournament Guidelines — softer secondary card */}
                <div className="game-card p-5 sm:p-6 border border-white/10 bg-[#071B35]/65">
                  <div className="flex items-center justify-between mb-3.5">
                    <h3 className="font-game font-black text-xs text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-[#FFC94A]" />
                      <span>TOURNAMENT REGULATIONS</span>
                    </h3>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => setShowSettingsModal(true)}
                        className="text-[10px] font-game font-bold text-[#35C5E8] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 text-xs font-game text-white/70 divide-y divide-white/10">
                    <div className="pt-2 flex justify-between">
                      <span className="text-white/50">Starting Purse:</span>
                      <span className="font-numbers font-black text-[#B8F34A]">
                        ₹{room.purse} Cr
                      </span>
                    </div>
                    <div className="pt-2 flex justify-between">
                      <span className="text-white/50">Gavel Countdown:</span>
                      <span className="font-numbers font-black text-[#35C5E8]">
                        {room.timerSeconds}s
                      </span>
                    </div>
                    <div className="pt-2 flex justify-between">
                      <span className="text-white/50">Squad Capacity:</span>
                      <span className="font-numbers font-black text-[#FFC94A]">
                        {room.minSquad} – {room.maxSquad} Players
                      </span>
                    </div>
                    <div className="pt-2 flex justify-between">
                      <span className="text-white/50">Bid Stepping:</span>
                      <span className="font-numbers font-black text-white">
                        +₹10 L (&lt;₹1 Cr) • +₹25 L (≥₹1 Cr)
                      </span>
                    </div>
                    <div className="pt-2 flex justify-between">
                      <span className="text-white/50">Base Prices:</span>
                      <span className="font-numbers font-black text-[#FFC94A]">
                        ₹50 L • ₹1 Cr • ₹2 Cr
                      </span>
                    </div>
                    <div className="pt-2 flex justify-between">
                      <span className="text-white/50">Max Managers:</span>
                      <span className="font-numbers font-black text-[#35C5E8]">
                        {room.maxParticipants} Teams
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Next Pre-Auction Steps Guidance */}
            <div className="game-card-elevated p-6 border border-[#35C5E8]/30 bg-[#071B35]/75 flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div>
                <span className="text-[10px] font-game font-black uppercase tracking-widest text-[#35C5E8] block mb-1">
                  PRE-AUCTION JOURNEY • STEP 4 &amp; STEP 5
                </span>
                <h3 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide leading-none">
                  INSPECT PLAYER SETS &amp; ACKNOWLEDGE AUCTION RULES
                </h3>
                <p className="text-xs font-game text-white/70 mt-1">
                  {startDisabledReason
                    ? startDisabledReason
                    : 'All participants have acknowledged the rules and are ready! Proceed to the Rules & Launch screen to start the auction.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    setActiveTab('sets');
                  }}
                  className="arcade-btn arcade-btn-dark px-4 py-3 text-xs uppercase border-[#FFC94A]/50 text-[#FFC94A] flex items-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-4 h-4" />
                  <span>View Player Pool &amp; Sets</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    setActiveTab('rules');
                  }}
                  className="arcade-btn arcade-btn-green px-5 py-3 text-xs sm:text-sm uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-[#071B35]" />
                  <span>{isHost ? 'Open Rules & Launch' : 'Read Auction Rules'}</span>
                  <ArrowRight className="w-4 h-4 text-[#071B35]" />
                </button>
              </div>
            </div>

            {/* Host Pre-Auction Control Panel (only shown on Lobby once everyone has acknowledged & readied up) */}
            {isHost && allAcknowledged && allReady && (
              <HostPreAuctionPanel
                room={room}
                eligiblePlayerCount={eligiblePlayerCount}
                firstSetSummary={setsOverview.find((s) => s.code === 'A')}
                canStartAuction={canStartAuction}
                startDisabledReason={startDisabledReason}
                isStartingAuction={isStartingAuction}
                onStartAuction={() => handleStartAuction()}
              />
            )}
          </div>
        )}

        {/* VIEW 2: FRANCHISE SELECTION */}
        {activeTab === 'franchises' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide">
                  SELECT YOUR FRANCHISE
                </h2>
                <p className="text-xs sm:text-sm text-white/70 font-medium mt-1">
                  Pick one of the 10 franchises for room{' '}
                  <strong className="text-[#FFC94A]">#{room.code}</strong>. Each team begins with{' '}
                  <strong className="text-[#B8F34A]">₹{room.purse} Cr</strong> and can belong to only one participant.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    setActiveTab('rules');
                  }}
                  className="arcade-btn arcade-btn-dark px-4 py-2 text-xs uppercase text-[#FFC94A] border-[#FFC94A]/40"
                >
                  Read Auction Rules
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    setActiveTab('lobby');
                  }}
                  onMouseEnter={handleHover}
                  className="arcade-btn arcade-btn-dark px-4 py-2 text-xs uppercase"
                >
                  Back to Participants
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {FRANCHISE_CATALOG.map((f) => {
                const claimedParticipant = claimedFranchiseMap.get(f.id);
                const isSelected = f.id === currentParticipant.selectedFranchise;
                const isClaimedByAi = Boolean(
                  claimedParticipant &&
                    claimedParticipant.isAi &&
                    claimedParticipant.id !== currentParticipant.id
                );
                const isClaimedByHuman = Boolean(
                  claimedParticipant &&
                    !claimedParticipant.isAi &&
                    claimedParticipant.id !== currentParticipant.id
                );
                const isPending = pendingFranchiseId === f.id;

                return (
                  <div
                    key={f.id}
                    className={`game-card p-5 sm:p-6 border-2 transition-all flex flex-col justify-between relative overflow-hidden ${
                      isSelected
                        ? 'bg-[#071B35] shadow-[0_0_25px_rgba(184,243,74,0.28)]'
                        : isClaimedByHuman
                        ? 'border-white/10 opacity-65 bg-[#071B35]/60'
                        : isClaimedByAi
                        ? 'border-[#38BDF8]/40 hover:border-[#38BDF8] bg-[#071B35]/85'
                        : 'border-white/15 hover:border-white/40 bg-[#071B35]'
                    }`}
                    style={
                      isSelected
                        ? {
                            borderColor: f.primaryColor,
                            boxShadow: `0 0 24px ${f.primaryColor}45`,
                          }
                        : undefined
                    }
                  >
                    <div
                      className="absolute top-0 left-0 right-0 h-2"
                      style={{
                        background: `linear-gradient(90deg, ${f.primaryColor}, ${f.secondaryColor})`,
                      }}
                    />

                    <div>
                      <div className="flex items-start justify-between gap-3 mb-3 mt-1.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <FranchiseBadge
                            shortName={f.shortName}
                            primaryColor={f.primaryColor}
                            secondaryColor={f.secondaryColor}
                            textColor={f.textColor}
                            size="md"
                            isActive={isSelected}
                          />
                          <div className="min-w-0">
                            <h3 className="font-game font-black text-sm sm:text-base text-white uppercase leading-tight">
                              {f.name}
                            </h3>
                            <span className="text-[10px] font-game text-white/60 block mt-0.5">
                              {f.shortName} • {f.city}
                            </span>
                          </div>
                        </div>

                        {isSelected ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#B8F34A] text-[#071B35] text-[10px] font-game font-black shrink-0">
                            SELECTED
                          </span>
                        ) : isClaimedByAi ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#38BDF8]/18 border border-[#38BDF8]/45 text-[#38BDF8] text-[9px] font-game font-bold flex items-center gap-1 shrink-0">
                            <Bot className="w-2.5 h-2.5" />
                            <span>AI SLOT</span>
                          </span>
                        ) : isClaimedByHuman ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#FF5D68]/20 border border-[#FF5D68]/40 text-[#FF5D68] text-[9px] font-game font-bold flex items-center gap-1 shrink-0">
                            <Lock className="w-2.5 h-2.5" />
                            <span>SELECTED</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-[#B8F34A]/15 border border-[#B8F34A]/40 text-[#B8F34A] text-[9px] font-game font-bold shrink-0">
                            AVAILABLE
                          </span>
                        )}
                      </div>

                      {/* Primary & Secondary Colour Swatches */}
                      <div className="flex items-center gap-2 mb-3 text-[10px] font-game text-white/65">
                        <span className="inline-flex items-center gap-1 bg-[#101C32] px-2 py-0.5 rounded border border-white/10">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/30"
                            style={{ backgroundColor: f.primaryColor }}
                          />
                          Primary
                        </span>
                        <span className="inline-flex items-center gap-1 bg-[#101C32] px-2 py-0.5 rounded border border-white/10">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/30"
                            style={{ backgroundColor: f.secondaryColor }}
                          />
                          Secondary
                        </span>
                      </div>

                      <div className="bg-[#101C32] p-2.5 rounded-xl border border-white/10 text-xs font-game space-y-1 mb-4">
                        <div className="flex justify-between">
                          <span className="text-white/50">Starting Purse:</span>
                          <span className="font-numbers font-black text-[#B8F34A]">
                            ₹{room.purse} Cr
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-white/50">Status:</span>
                          <span
                            className={`font-bold ${
                              claimedParticipant
                                ? 'text-[#FFC94A]'
                                : 'text-[#35C5E8]'
                            }`}
                          >
                            {claimedParticipant
                              ? `Selected by ${claimedParticipant.displayName}`
                              : 'Available'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isClaimedByHuman || !!pendingFranchiseId}
                      onClick={() => handleSelectFranchise(f)}
                      onMouseEnter={handleHover}
                      className={`arcade-btn w-full min-h-[46px] py-3 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? 'arcade-btn-green'
                          : isClaimedByHuman
                          ? 'bg-white/5 text-white/40 border-white/10 cursor-not-allowed shadow-none'
                          : isClaimedByAi
                          ? 'arcade-btn-dark border-[#38BDF8]/50 text-[#38BDF8] hover:border-[#38BDF8]'
                          : 'arcade-btn-dark border-white/25 hover:border-[#35C5E8]'
                      }`}
                    >
                      {isPending ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>SELECTING...</span>
                        </>
                      ) : isSelected ? (
                        <>
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>SELECTED ({f.shortName})</span>
                        </>
                      ) : isClaimedByHuman ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>SELECTED BY {claimedParticipant?.displayName}</span>
                        </>
                      ) : isClaimedByAi ? (
                        <>
                          <Bot className="w-3.5 h-3.5" />
                          <span>CLAIM FROM AI ({f.shortName})</span>
                        </>
                      ) : (
                        <span>SELECT {f.shortName}</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 3: PRE-AUCTION RULES & ACKNOWLEDGEMENT */}
        {activeTab === 'rules' && (
          <div className="space-y-6">
            <PreAuctionRulesScreen
              room={room}
              currentParticipant={currentParticipant}
              isAcknowledging={isAcknowledgingRules}
              isTogglingReady={isTogglingReady}
              onAcknowledgeChange={handleAcknowledgeRules}
              onToggleReady={handleToggleReady}
              onGoToFranchises={() => setActiveTab('franchises')}
              onGoToSets={() => setActiveTab('sets')}
              onBackToLobby={() => setActiveTab('lobby')}
            />

            {isHost && (
              <HostPreAuctionPanel
                room={room}
                eligiblePlayerCount={eligiblePlayerCount}
                firstSetSummary={setsOverview.find((s) => s.code === 'A')}
                canStartAuction={canStartAuction}
                startDisabledReason={startDisabledReason}
                isStartingAuction={isStartingAuction}
                onStartAuction={() => handleStartAuction()}
              />
            )}
          </div>
        )}

        {/* VIEW 4: AUCTION SETS OVERVIEW & PREVIEW */}
        {activeTab === 'sets' && (
          <div className="space-y-5">
            <div className="game-card-elevated p-4 sm:p-5 border-2 border-[#FFC94A]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-game font-black uppercase tracking-widest text-[#FFC94A] block">
                  STEP 4 • PLAYER POOL &amp; SET OVERVIEW (READ-ONLY PREVIEW)
                </span>
                <p className="text-xs font-game text-white/75 mt-0.5">
                  Explore Sets A → P and the separate Set O Unsold stage. After reviewing, continue to the mandatory Auction Rules screen.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    setActiveTab('lobby');
                  }}
                  className="arcade-btn arcade-btn-dark px-3.5 py-2 text-xs uppercase"
                >
                  ← Participants
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSound('button-click');
                    setActiveTab('rules');
                  }}
                  data-testid="sets-to-rules-btn"
                  className="arcade-btn arcade-btn-green px-4 py-2 text-xs uppercase flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#071B35]" />
                  <span>Next: Read Auction Rules</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#071B35]" />
                </button>
              </div>
            </div>

            <SetOverviewBrowser
              sets={setsOverview}
              playersBySet={playersBySet}
              setO={setOOverview}
              mode="lobby"
              isHost={isHost}
              isLoading={isLoadingSets}
              error={setsLoadError}
              isSubmittingEnter={isStartingAuction}
              enterDisabledReason={
                startDisabledReason ??
                (!allAcknowledged || !allReady
                  ? 'All participants must acknowledge the Auction Rules and mark Ready before starting.'
                  : null)
              }
              enterButtonLabel="Enter This Set"
              onRetry={loadLobbySets}
              onEnterSet={(setCode) => handleStartAuction(setCode)}
            />
          </div>
        )}
      </main>

      {/* Host Room Settings Modal */}
      {isHost && (
        <RoomSettingsModal
          isOpen={showSettingsModal}
          room={room}
          isSaving={isSavingSettings}
          onClose={() => setShowSettingsModal(false)}
          onSave={handleSaveSettings}
        />
      )}

      {/* Leave Room Confirmation Modal */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div
            className="fixed inset-0 bg-[#071B35]/85 backdrop-blur-md"
            onClick={() => !isLeaving && setShowLeaveModal(false)}
          />
          <div className="relative w-full max-w-sm game-card-elevated p-6 z-10 border-2 border-[#FF5D68]/50 text-center">
            <LogOut className="w-10 h-10 text-[#FF5D68] mx-auto mb-3" />
            <h3 className="font-display text-3xl uppercase text-white mb-1">
              LEAVE THIS LOBBY?
            </h3>
            <p className="text-xs text-white/70 mb-5">
              {isHost
                ? 'As the host, leaving will transfer host control to the next manager or close the room if empty.'
                : 'Your franchise claim will be released so other managers can pick it.'}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={isLeaving}
                onClick={() => setShowLeaveModal(false)}
                className="arcade-btn arcade-btn-dark px-5 py-2.5 text-xs"
              >
                STAY IN LOBBY
              </button>
              <button
                type="button"
                disabled={isLeaving}
                onClick={handleLeaveConfirmed}
                className="arcade-btn arcade-btn-orange px-5 py-2.5 text-xs flex items-center gap-1.5"
              >
                {isLeaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isLeaving ? 'LEAVING...' : 'YES, LEAVE'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Host Remove Participant Confirmation Modal */}
      {confirmRemoveParticipant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div
            className="fixed inset-0 bg-[#071B35]/85 backdrop-blur-md"
            onClick={() => !removingId && setConfirmRemoveParticipant(null)}
          />
          <div className="relative w-full max-w-sm game-card-elevated p-6 z-10 border-2 border-[#FF8138]/60 text-center">
            <UserX className="w-10 h-10 text-[#FF8138] mx-auto mb-3" />
            <h3 className="font-display text-3xl uppercase text-white mb-1">
              REMOVE MANAGER?
            </h3>
            <p className="text-xs text-white/70 mb-5">
              Remove{' '}
              <strong className="text-white">
                {confirmRemoveParticipant.displayName}
              </strong>{' '}
              from this lobby? Their selected franchise will become available.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={!!removingId}
                onClick={() => setConfirmRemoveParticipant(null)}
                className="arcade-btn arcade-btn-dark px-5 py-2.5 text-xs"
              >
                CANCEL
              </button>
              <button
                type="button"
                disabled={!!removingId}
                onClick={handleConfirmRemove}
                className="arcade-btn arcade-btn-orange px-5 py-2.5 text-xs flex items-center gap-1.5"
              >
                {removingId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{removingId ? 'REMOVING...' : 'REMOVE'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}

export default function WaitingLobbyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#101C32]" />}>
      <WaitingLobbyContent />
    </Suspense>
  );
}
