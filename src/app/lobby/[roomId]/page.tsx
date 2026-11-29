'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { RoomSettingsModal } from '@/components/lobby/RoomSettingsModal';
import { SetOverviewBrowser } from '@/components/sets/SetOverviewBrowser';
import { FRANCHISE_CATALOG, getFranchiseById, type FranchiseMetadata } from '@/lib/franchises';
import { useAudio } from '@/context/AudioContext';
import { fetchSetsOverviewApi } from '@/lib/api/sets-client';
import type {
  SetOUnsoldSummary,
  SetOverviewPlayer,
  SetOverviewSummary,
} from '@/lib/set-overview';
import {
  fetchRoomApi,
  fetchSocketTokenApi,
  joinRoomApi,
  leaveRoomApi,
  removeParticipantApi,
  selectFranchiseApi,
  startAuctionApi,
  toggleReadyApi,
  updateRoomSettingsApi,
} from '@/lib/api/rooms-client';
import { saveAuctionLaunchContext } from '@/lib/room-store';
import { useRoomSocket } from '@/lib/realtime/use-room-socket';
import type { PublicParticipant, PublicRoomSnapshot } from '@/lib/services/room-service';
import type { UpdateRoomSettingsInput } from '@/lib/validation/rooms';
import {
  Users,
  Copy,
  Check,
  Play,
  Shield,
  Crown,
  ChevronRight,
  ArrowLeft,
  Clock,
  Coins,
  TrendingUp,
  Lock,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  Sliders,
  UserX,
  Wifi,
  WifiOff,
  Loader2,
  LogOut,
  ArrowRight,
  Layers,
} from 'lucide-react';

function WaitingLobbyContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = ((params?.roomId as string) || '').toUpperCase().replace(/^#/, '');

  const { playSound, unlockAudio } = useAudio();

  const [room, setRoom] = useState<PublicRoomSnapshot | null>(null);
  const [currentParticipantId, setCurrentParticipantId] = useState<string | null>(null);
  const [socketToken, setSocketToken] = useState<string | null>(null);
  const [eligiblePlayerCount, setEligiblePlayerCount] = useState<number | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [wasRemoved, setWasRemoved] = useState(false);

  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'lobby' | 'franchises' | 'sets'>(
    searchParams?.get('tab') === 'franchises'
      ? 'franchises'
      : searchParams?.get('tab') === 'sets'
      ? 'sets'
      : 'lobby'
  );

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
  const [isTogglingReady, setIsTogglingReady] = useState(false);
  const [isStartingAuction, setIsStartingAuction] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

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
      if (typeof data.eligiblePlayerCount === 'number') {
        setEligiblePlayerCount(data.eligiblePlayerCount);
      }

      if (data.room.status === 'starting' && data.currentParticipantId) {
        saveAuctionLaunchContext(data.room, data.currentParticipantId);
        router.replace(`/auction/${data.room.code}`);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load lobby.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [roomCode, router]);

  useEffect(() => {
    loadRoom();
  }, [loadRoom]);

  const loadLobbySets = useCallback(async () => {
    if (!roomCode) return;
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
  }, [roomCode]);

  useEffect(() => {
    loadLobbySets();
  }, [loadLobbySets]);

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
      playSound('auction-start');
      saveAuctionLaunchContext(updatedRoom, currentParticipantId);
      router.push(redirectUrl);
    },
    [currentParticipantId, playSound, router]
  );

  const {
    connectionStatus,
    emitSelectFranchise,
    emitToggleReady,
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
              You have been removed from <strong className="text-white">{room.name}</strong> by the room host.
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
  const currentParticipant = room.participants.find(
    (p) => p.id === currentParticipantId
  );

  if (!currentParticipant) {
    const isJoinBlocked =
      room.status !== 'waiting' ||
      room.participants.length >= room.maxParticipants;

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
              {room.name}
            </h1>
            <p className="text-xs text-white/70 mb-5">
              {room.participants.length}/{room.maxParticipants} managers currently in lobby • Purse ₹{room.purse} Cr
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
  const userFranchise = getFranchiseById(currentParticipant.selectedFranchise);
  const hostParticipant = room.participants.find((p) => p.isHost);

  const readyCount = room.participants.filter((p) => p.isReady).length;
  const totalCount = room.participants.length;
  const allHaveFranchise = room.participants.every((p) => !!p.selectedFranchise);
  const uniqueFranchises =
    new Set(room.participants.map((p) => p.selectedFranchise).filter(Boolean))
      .size === totalCount;
  const allReady = totalCount > 0 && readyCount === totalCount;
  const hasEligiblePlayers =
    eligiblePlayerCount === null || eligiblePlayerCount > 0;
  const canStartAuction =
    isHost &&
    room.status === 'waiting' &&
    totalCount >= 2 &&
    allHaveFranchise &&
    uniqueFranchises &&
    allReady &&
    hasEligiblePlayers;

  let startDisabledReason: string | null = null;
  if (eligiblePlayerCount === 0) {
    startDisabledReason =
      'Cannot start: no eligible players are available in the player pool.';
  } else if (totalCount < 2) {
    startDisabledReason = 'Requires at least 2 managers in the lobby';
  } else if (!allHaveFranchise) {
    startDisabledReason = 'Every manager must select a franchise first';
  } else if (!allReady) {
    startDisabledReason = `Waiting for all managers to be ready (${readyCount}/${totalCount})`;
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

    setIsTogglingReady(true);
    try {
      const nextReady = !isUserReady;
      const ack = await emitToggleReady(nextReady);
      if (ack) {
        if (!ack.ok) {
          playSound('error');
          setActionError(ack.error);
        } else {
          playSound('button-click');
        }
      } else {
        const res = await toggleReadyApi(room.code, nextReady);
        setRoom(res.room);
        playSound('button-click');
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
    if (existingClaim && existingClaim.id !== currentParticipant.id) {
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
      const ack = await emitStartAuction(initialSetCode);
      if (ack) {
        if (!ack.ok) {
          if (ack.code === 'ROOM_ALREADY_STARTED') {
            const latest = await fetchRoomApi(room.code);
            if (latest.room.status === 'starting') {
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
        const res = await startAuctionApi(room.code, initialSetCode);
        handleRoomStarting(res.redirectUrl, res.room);
      }
    } catch (err) {
      const errCode = (err as { code?: string })?.code;
      if (errCode === 'ROOM_ALREADY_STARTED') {
        try {
          const latest = await fetchRoomApi(room.code);
          if (latest.room.status === 'starting') {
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
      label: 'RECONNECTING...',
      color: 'bg-[#FFC94A]/15 border-[#FFC94A]/40 text-[#FFC94A]',
      icon: <RefreshCw className="w-3.5 h-3.5 animate-spin" />,
    },
    disconnected: {
      label: 'OFFLINE (REST FALLBACK)',
      color: 'bg-[#FF8138]/15 border-[#FF8138]/40 text-[#FF8138]',
      icon: <WifiOff className="w-3.5 h-3.5" />,
    },
  }[connectionStatus];

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white select-none">
      <StadiumIllustration showCrowd={true} showPitch={true} />

      <TopNavigation showDemoBadge={false} />

      <main className="relative z-10 flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 w-full">
        {/* Top Bar: Leave Lobby + Connection Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <button
            type="button"
            onClick={() => {
              playSound('modal-open');
              setShowLeaveModal(true);
            }}
            onMouseEnter={handleHover}
            className="inline-flex items-center gap-1.5 text-xs font-game font-bold text-white/70 hover:text-[#FF5D68] transition-colors py-1.5 px-3 rounded-xl bg-[#071B35]/80 border border-white/15 w-fit cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>LEAVE LOBBY</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-game font-bold ${connectionBadge.color}`}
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
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#071B35]/80 border border-white/15 text-[11px] font-game text-white/70 hover:text-white cursor-pointer"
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
            className="mb-5 p-3.5 rounded-2xl bg-[#FF5D68]/20 border border-[#FF5D68]/50 text-[#FF5D68] text-xs font-game font-bold flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-[10px] uppercase font-mono underline hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {noticeMessage && (
          <div className="mb-5 p-3 rounded-2xl bg-[#35C5E8]/15 border border-[#35C5E8]/40 text-[#35C5E8] text-xs font-game font-bold flex items-center gap-2">
            <Sliders className="w-4 h-4 shrink-0" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {/* HERO BANNER */}
        <div className="game-card-elevated p-6 sm:p-8 border-2 border-[#B8F34A]/40 shadow-[0_20px_70px_rgba(0,0,0,0.85)] mb-6 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-game font-bold bg-[#B8F34A]/20 text-[#B8F34A] border border-[#B8F34A]/40 animate-pulse flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#B8F34A]" />
                  <span>MULTIPLAYER LOBBY OPEN</span>
                </span>
                <span className="text-xs font-game text-[#35C5E8]">
                  • {readyCount}/{totalCount} MANAGERS READY
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl text-white uppercase tracking-wide leading-tight">
                {room.name}
              </h1>

              <div className="flex items-center gap-3 mt-2 text-xs font-game text-white/70 flex-wrap">
                <span className="flex items-center gap-1 bg-[#071B35] px-2.5 py-1 rounded-lg border border-white/10">
                  <Crown className="w-3.5 h-3.5 text-[#FFC94A]" />
                  <span>
                    HOST:{' '}
                    <strong className="text-white">
                      {hostParticipant?.displayName || 'Host'}
                    </strong>
                  </span>
                </span>
                <span>•</span>
                <span>
                  Capacity: {totalCount}/{room.maxParticipants} Managers
                </span>
              </div>
            </div>

            {/* Right: Copyable Room Code & Host Start CTA */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="bg-[#071B35] border-2 border-white/20 rounded-2xl p-3 flex items-center justify-between sm:justify-start gap-3">
                <div className="text-left">
                  <span className="text-[10px] font-game text-white/50 uppercase block leading-none">
                    ROOM CODE
                  </span>
                  <span className="font-numbers font-black text-xl sm:text-2xl text-[#FFC94A] tracking-wider">
                    #{room.code}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  onMouseEnter={handleHover}
                  className={`arcade-btn px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer ${
                    copied ? 'arcade-btn-green' : 'arcade-btn-dark border-white/25'
                  }`}
                  title="Copy room code"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'COPIED' : 'COPY'}</span>
                </button>
              </div>

              {isHost && (
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    disabled={!canStartAuction || isStartingAuction}
                    onClick={() => handleStartAuction()}
                    onMouseEnter={handleHover}
                    className={`arcade-btn py-3.5 px-6 text-sm sm:text-base flex items-center justify-center gap-2.5 tracking-wider shadow-lg ${
                      canStartAuction && !isStartingAuction
                        ? 'arcade-btn-green cursor-pointer shadow-[0_6px_0_#5E9911,0_12px_25px_rgba(184,243,74,0.4)]'
                        : 'bg-white/10 text-white/40 border-white/10 cursor-not-allowed shadow-none'
                    }`}
                  >
                    {isStartingAuction ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Play className="w-5 h-5 text-[#071B35]" />
                    )}
                    <span>
                      {isStartingAuction ? 'STARTING...' : 'START LIVE AUCTION'}
                    </span>
                  </button>
                  {startDisabledReason && (
                    <span className="text-[10px] font-game text-[#FF8138] mt-1.5 flex items-center gap-1 text-center">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>{startDisabledReason}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Room Settings Pill Strip */}
          <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs font-game">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-3 py-1 rounded-xl bg-[#071B35] border border-white/10 text-[#B8F34A] flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[#FFC94A]" />
                <span>Purse: ₹{room.purse} Cr</span>
              </span>
              <span className="px-3 py-1 rounded-xl bg-[#071B35] border border-white/10 text-[#35C5E8] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Clock: {room.timerSeconds}s</span>
              </span>
              <span className="px-3 py-1 rounded-xl bg-[#071B35] border border-white/10 text-[#FFC94A] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>
                  Squad: {room.minSquad}–{room.maxSquad} Players
                </span>
              </span>
              <span className="px-3 py-1 rounded-xl bg-[#071B35] border border-white/10 text-white/80 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#B8F34A]" />
                <span>Increments: +₹10 L (&lt;₹1 Cr) / +₹25 L (≥₹1 Cr)</span>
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
                className="arcade-btn arcade-btn-dark px-3.5 py-1.5 text-[11px] flex items-center gap-1.5 text-[#35C5E8] border-[#35C5E8]/40 hover:border-[#35C5E8]"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>EDIT SETTINGS</span>
              </button>
            )}
          </div>
        </div>

        {/* Mode Navigation Tabs */}
        <div className="flex items-center gap-2 mb-6 border-b border-white/10 pb-3 flex-wrap">
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              setActiveTab('lobby');
            }}
            onMouseEnter={handleHover}
            className={`py-2 px-4 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'lobby'
                ? 'bg-[#B8F34A] text-[#071B35] shadow-md'
                : 'text-white/60 hover:text-white bg-[#071B35]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>
              MANAGERS LOBBY ({totalCount}/{room.maxParticipants})
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              setActiveTab('franchises');
            }}
            onMouseEnter={handleHover}
            className={`py-2 px-4 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'franchises'
                ? 'bg-[#35C5E8] text-[#071B35] shadow-md'
                : 'text-white/60 hover:text-white bg-[#071B35]'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>
              FRANCHISE SELECTION ({FRANCHISE_CATALOG.length - claimedFranchiseMap.size}{' '}
              AVAILABLE)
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
            className={`py-2 px-4 rounded-xl font-game font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'sets'
                ? 'bg-[#FFC94A] text-[#071B35] shadow-md'
                : 'text-white/60 hover:text-white bg-[#071B35]'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>
              AUCTION SETS ({setsOverview.length || 15} SETS)
            </span>
          </button>
        </div>

        {/* VIEW 1: LOBBY & PARTICIPANTS */}
        {activeTab === 'lobby' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 8 Cols: Participants Roster */}
            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B8F34A] animate-pulse" />
                  <h2 className="font-game font-black text-xs sm:text-sm text-white uppercase tracking-wider">
                    CONNECTED MANAGERS ({totalCount}/{room.maxParticipants})
                  </h2>
                </div>
                {totalCount < 2 && (
                  <span className="text-[11px] font-game text-[#FFC94A]">
                    Share code #{room.code} to invite rivals
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {room.participants.map((p) => {
                  const pFranchise = getFranchiseById(p.selectedFranchise);
                  const isCurrent = p.id === currentParticipant.id;

                  return (
                    <div
                      key={p.id}
                      className={`game-card p-4 flex flex-col justify-between border-2 transition-all relative ${
                        isCurrent
                          ? 'border-[#B8F34A] bg-[#071B35]/95 shadow-[0_0_20px_rgba(184,243,74,0.25)]'
                          : 'border-white/15 bg-[#071B35]/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5 mb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-11 h-11 rounded-2xl flex items-center justify-center font-display text-xl text-white font-black shadow-md shrink-0 border-2"
                            style={{
                              backgroundColor:
                                pFranchise?.primaryColor || '#2563EB',
                              borderColor: pFranchise?.accentColor || '#35C5E8',
                            }}
                          >
                            {p.displayName.charAt(0).toUpperCase()}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-game font-black text-sm text-white truncate max-w-[130px]">
                                {p.displayName}
                              </span>
                              {p.isHost && (
                                <span
                                  title="Room Host"
                                  className="px-1.5 py-0.5 rounded bg-[#FFC94A] text-[#071B35] text-[9px] font-game font-bold flex items-center gap-0.5"
                                >
                                  <Crown className="w-2.5 h-2.5" />
                                  <span>HOST</span>
                                </span>
                              )}
                              {isCurrent && (
                                <span className="px-1.5 py-0.5 rounded bg-[#B8F34A] text-[#071B35] text-[9px] font-game font-bold">
                                  YOU
                                </span>
                              )}
                            </div>

                            {pFranchise ? (
                              <div className="flex items-center gap-1.5 mt-0.5 text-xs text-white/70 truncate">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: pFranchise.primaryColor,
                                  }}
                                />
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

                      <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-[10px] font-game">
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            p.isOnline ? 'text-[#B8F34A]' : 'text-white/40'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              p.isOnline
                                ? 'bg-[#B8F34A] animate-pulse'
                                : 'bg-white/30'
                            }`}
                          />
                          <span>{p.isOnline ? 'ONLINE' : 'OFFLINE'}</span>
                        </span>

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

                {/* Open Slots */}
                {Array.from({
                  length: Math.max(0, room.maxParticipants - totalCount),
                }).map((_, i) => (
                  <div
                    key={`empty-${i}`}
                    className="game-card p-4 border-2 border-dashed border-white/15 bg-[#071B35]/40 flex flex-col items-center justify-center text-center py-6"
                  >
                    <Users className="w-6 h-6 text-white/20 mb-1" />
                    <span className="font-game font-black text-xs text-white/40 uppercase">
                      SLOT #{totalCount + i + 1} OPEN
                    </span>
                    <span className="text-[10px] font-mono text-white/30 mt-0.5">
                      Share Code: #{room.code}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right 4 Cols: Current User Control Console */}
            <div className="lg:col-span-4 space-y-5">
              <div className="game-card-elevated p-5 border-2 border-[#B8F34A] shadow-[0_10px_40px_rgba(184,243,74,0.2)]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-game font-black uppercase text-[#B8F34A] tracking-wider">
                    YOUR MANAGER CONTROL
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
                    <span>{userFranchise ? 'Change Club' : 'Pick Club'}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {userFranchise ? (
                  <div className="flex items-center gap-3.5 mb-4 bg-[#071B35] p-3 rounded-2xl border border-white/15">
                    <FranchiseBadge
                      shortName={userFranchise.shortName}
                      primaryColor={userFranchise.primaryColor}
                      secondaryColor={userFranchise.secondaryColor}
                      size="md"
                      isActive={true}
                    />
                    <div>
                      <h3 className="font-game font-black text-sm text-white uppercase">
                        {userFranchise.name}
                      </h3>
                      <p className="text-[11px] text-white/60">
                        Purse:{' '}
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

                <button
                  type="button"
                  disabled={isTogglingReady || (!userFranchise && !isUserReady)}
                  onClick={handleToggleReady}
                  onMouseEnter={handleHover}
                  className={`arcade-btn w-full py-3.5 text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50 disabled:cursor-not-allowed ${
                    isUserReady
                      ? 'arcade-btn-dark border-[#FF8138]/50 text-[#FF8138] hover:border-[#FF8138]'
                      : 'arcade-btn-green'
                  }`}
                >
                  {isTogglingReady ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isUserReady ? (
                    <span>NOT READY (EDIT SQUAD)</span>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>I AM READY TO BID!</span>
                    </>
                  )}
                </button>

                {!userFranchise && (
                  <p className="text-[10px] text-center font-game text-[#FFC94A] mt-2">
                    Pick an available franchise before marking ready.
                  </p>
                )}

                {isUserReady && (
                  <p className="text-[10px] text-center font-game text-[#B8F34A] mt-2">
                    ✓ You are locked in and ready for the hammer!
                  </p>
                )}
              </div>

              {/* Tournament Guidelines */}
              <div className="game-card p-5 border border-white/15">
                <div className="flex items-center justify-between mb-3">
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
                    <span className="text-white/50">Virtual Purse:</span>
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

                <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5 text-[11px] font-game text-white/70">
                  <div className="font-black uppercase text-[10px] tracking-wider text-[#B8F34A]">
                    OFFICIAL AUCTION RULES
                  </div>
                  <p>• 300-player pool across Sets A–N &amp; P (₹50 L, ₹1 Cr, ₹2 Cr base prices).</p>
                  <p>• Highest valid bid at timer end wins; franchises cannot exceed remaining purse.</p>
                  <p>• Unsold capped players are logged to Set O; uncapped unsold players are excluded.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: FRANCHISE SELECTION */}
        {activeTab === 'franchises' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide">
                  CLAIM YOUR FRANCHISE IDENTITY
                </h2>
                <p className="text-xs sm:text-sm text-white/70 font-medium mt-1">
                  Pick an available franchise for room{' '}
                  <strong className="text-[#FFC94A]">#{room.code}</strong>. Two
                  managers cannot claim the same club.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  playSound('button-click');
                  setActiveTab('lobby');
                }}
                onMouseEnter={handleHover}
                className="arcade-btn arcade-btn-dark px-4 py-2 text-xs uppercase"
              >
                Back to Lobby Roster
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {FRANCHISE_CATALOG.map((f) => {
                const claimedParticipant = claimedFranchiseMap.get(f.id);
                const isSelected = f.id === currentParticipant.selectedFranchise;
                const isClaimedByOther =
                  !!claimedParticipant &&
                  claimedParticipant.id !== currentParticipant.id;
                const isPending = pendingFranchiseId === f.id;

                return (
                  <div
                    key={f.id}
                    className={`game-card p-5 border-2 transition-all flex flex-col justify-between relative overflow-hidden ${
                      isSelected
                        ? 'border-[#B8F34A] bg-[#071B35] shadow-[0_0_25px_rgba(184,243,74,0.3)]'
                        : isClaimedByOther
                        ? 'border-white/10 opacity-50 bg-[#071B35]/50'
                        : 'border-white/15 hover:border-white/35 bg-[#071B35]'
                    }`}
                  >
                    <div
                      className="absolute top-0 left-0 right-0 h-1.5"
                      style={{
                        background: `linear-gradient(90deg, ${f.primaryColor}, ${f.secondaryColor})`,
                      }}
                    />

                    <div>
                      <div className="flex items-start justify-between gap-3 mb-3 mt-1">
                        <div className="flex items-center gap-3">
                          <FranchiseBadge
                            shortName={f.shortName}
                            primaryColor={f.primaryColor}
                            secondaryColor={f.secondaryColor}
                            size="md"
                            isActive={isSelected}
                          />
                          <div>
                            <h3 className="font-game font-black text-sm sm:text-base text-white uppercase">
                              {f.name}
                            </h3>
                            <span className="text-[10px] font-game text-white/50 block">
                              {f.city} • {f.homeGround}
                            </span>
                          </div>
                        </div>

                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full bg-[#B8F34A] text-[#071B35] text-[10px] font-game font-black">
                            YOUR CLUB
                          </span>
                        )}
                        {isClaimedByOther && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FF5D68]/20 border border-[#FF5D68]/40 text-[#FF5D68] text-[9px] font-game font-bold flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>TAKEN</span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-white/60 italic mb-4 font-medium">
                        &quot;{f.motto}&quot;
                      </p>

                      <div className="bg-[#101C32] p-2.5 rounded-xl border border-white/10 text-xs font-game space-y-1 mb-4">
                        <div className="flex justify-between">
                          <span className="text-white/50">Allocated Purse:</span>
                          <span className="font-numbers font-black text-[#B8F34A]">
                            ₹{room.purse} Cr
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-white/50">Squad Slots:</span>
                          <span className="font-numbers text-white">
                            {room.minSquad}–{room.maxSquad} Players
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isClaimedByOther || !!pendingFranchiseId}
                      onClick={() => handleSelectFranchise(f)}
                      onMouseEnter={handleHover}
                      className={`arcade-btn w-full py-2.5 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? 'arcade-btn-green'
                          : isClaimedByOther
                          ? 'bg-white/5 text-white/30 border-white/10 cursor-not-allowed shadow-none'
                          : 'arcade-btn-dark border-white/25 hover:border-[#35C5E8]'
                      }`}
                    >
                      {isPending ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>CLAIMING...</span>
                        </>
                      ) : isSelected ? (
                        <>
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>CURRENTLY SELECTED</span>
                        </>
                      ) : isClaimedByOther ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>CLAIMED BY {claimedParticipant?.displayName}</span>
                        </>
                      ) : (
                        <span>CLAIM THIS FRANCHISE</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 3: AUCTION SETS OVERVIEW & PREVIEW */}
        {activeTab === 'sets' && (
          <SetOverviewBrowser
            sets={setsOverview}
            playersBySet={playersBySet}
            setO={setOOverview}
            mode="lobby"
            isHost={isHost}
            isLoading={isLoadingSets}
            error={setsLoadError}
            isSubmittingEnter={isStartingAuction}
            enterDisabledReason={startDisabledReason}
            enterButtonLabel="Enter This Set"
            onRetry={loadLobbySets}
            onEnterSet={(setCode) => handleStartAuction(setCode)}
          />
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
