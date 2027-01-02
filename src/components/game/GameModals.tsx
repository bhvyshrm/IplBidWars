'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  X,
  Gavel,
  Shield,
  Users,
  Trophy,
  ArrowRight,
  Check,
  Gamepad2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { FRANCHISE_CATALOG, getFranchiseById } from '@/lib/franchises';
import { DEFAULT_TIMER_SECONDS, INITIAL_PURSE_CRORES } from '@/lib/auction-rules';
import { createRoomApi, joinRoomApi } from '@/lib/api/rooms-client';
import { FranchiseBadge } from './FranchiseBadge';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

// ==========================================
// 1. HOW TO PLAY MODAL
// ==========================================
interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPlayNow: () => void;
}

export function HowToPlayModal({ isOpen, onClose, onOpenPlayNow }: HowToPlayModalProps) {
  const { playSound, unlockAudio } = useAudio();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSound('button-click');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, playSound]);

  if (!isOpen) return null;

  const handleClose = () => {
    playSound('button-click');
    onClose();
  };

  const handleOpenPlay = () => {
    unlockAudio();
    playSound('button-click');
    onClose();
    onOpenPlayNow();
  };

  const handleHover = () => {
    playSound('button-hover');
  };

  const steps = [
    {
      step: '01',
      title: 'CREATE OR JOIN A ROOM',
      desc: 'Start a private arcade lobby or jump into a match with your friends using a room code.',
      color: '#35C5E8',
      icon: <Users className="w-6 h-6 text-[#35C5E8]" />,
    },
    {
      step: '02',
      title: 'PICK YOUR FRANCHISE',
      desc: 'Claim one of the 10 iconic franchises, unlock your virtual purse, and defend your territory.',
      color: '#FF8138',
      icon: <Shield className="w-6 h-6 text-[#FF8138]" />,
    },
    {
      step: '03',
      title: 'BID FOR YOUR FAVOURITE PLAYERS',
      desc: 'Outsmart rival managers! Place live bids before the 15-second gavel countdown hits zero.',
      color: '#B8F34A',
      icon: <Gavel className="w-6 h-6 text-[#B8F34A]" />,
    },
    {
      step: '04',
      title: 'BUILD YOUR CHAMPION SQUAD',
      desc: 'Draft 18–25 star cricketers, balance overseas slots, and assemble an unstoppable Dream XI.',
      color: '#FFC94A',
      icon: <Trophy className="w-6 h-6 text-[#FFC94A]" />,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="How to Play"
    >
      <div className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md" onClick={handleClose} />

      <div className="relative w-full sm:max-w-xl game-card-elevated rounded-t-3xl sm:rounded-3xl p-5 sm:p-7 z-10 text-left border-t-2 sm:border-2 border-[#38BDF8]/45 shadow-[0_20px_60px_rgba(0,0,0,0.85)] max-h-[90dvh] overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          onMouseEnter={handleHover}
          aria-label="Close How to Play"
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/[0.04] border border-white/15 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.1] hover:border-white/25 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#B8F34A] animate-pulse" />
          <span className="font-game text-xs font-black tracking-widest text-[#B8F34A] uppercase">
            GAMEPLAY GUIDE
          </span>
        </div>
        <h3 className="font-display text-4xl sm:text-5xl text-white tracking-wide uppercase leading-none mb-1">
          HOW TO PLAY
        </h3>
        <p className="text-xs sm:text-sm text-[#35C5E8] font-medium mb-6">
          Four fast steps to become the ultimate cricket auction kingpin.
        </p>

        {/* Steps Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-6">
          {steps.map((s) => (
            <div
              key={s.step}
              className="bg-[#071B35]/90 border border-white/15 rounded-2xl p-4 flex flex-col justify-between hover:border-white/40 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center border"
                  style={{ backgroundColor: `${s.color}20`, borderColor: `${s.color}60` }}
                >
                  {s.icon}
                </div>
                <span className="font-numbers font-black text-xs text-white/40">STEP {s.step}</span>
              </div>
              <div>
                <h4 className="font-game font-black text-sm text-white uppercase tracking-wide mb-1">
                  {s.title}
                </h4>
                <p className="text-xs text-white/70 leading-relaxed">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Footer CTA */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/15">
          <span className="text-xs text-slate-300/80 font-medium">Ready to test your bidding instinct?</span>
          <button
            type="button"
            onClick={handleOpenPlay}
            onMouseEnter={handleHover}
            className="stadium-btn-tier1 !min-h-[48px] px-6 py-2.5 text-sm w-full sm:w-auto"
          >
            LET&apos;S PLAY NOW!
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 2. GAME RULES MODAL
// ==========================================
interface GameRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GameRulesModal({ isOpen, onClose }: GameRulesModalProps) {
  const { playSound } = useAudio();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSound('button-click');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, playSound]);

  if (!isOpen) return null;

  const handleClose = () => {
    playSound('button-click');
    onClose();
  };

  const handleHover = () => {
    playSound('button-hover');
  };

  const rules = [
    {
      badge: 'PURSE',
      title: 'VIRTUAL PURSE ALLOCATION',
      desc: 'Each franchise starts with ₹100.0 Crore virtual purse. You cannot place bids that exceed your remaining funds.',
      color: '#FFC94A',
    },
    {
      badge: 'TIERS',
      title: 'PLAYER BASE PRICES',
      desc: 'Players start at official base prices: ₹50 Lakh, ₹1 Crore, or ₹2 Crore. Bidding begins at the player’s base price.',
      color: '#35C5E8',
    },
    {
      badge: 'INCREMENTS',
      title: 'OFFICIAL BID INCREMENTS',
      desc: 'Bids increase by +₹10 Lakh below ₹1 Crore (e.g. ₹90 L → ₹1 Cr), and +₹25 Lakh at or above ₹1 Crore (e.g. ₹1 Cr → ₹1.25 Cr).',
      color: '#B8F34A',
    },
    {
      badge: 'HAMMER',
      title: '15-SECOND GAVEL COUNTDOWN',
      desc: 'The auctioneer counts down from 15s. Every new bid resets the clock to 15s. Highest bidder wins on hammer down.',
      color: '#FF8138',
    },
    {
      badge: 'DEDUCTION',
      title: 'PURSE & ROSTER UPDATES',
      desc: 'Winning a player instantly deducts the final hammer price from your purse and fills one squad slot.',
      color: '#35C5E8',
    },
    {
      badge: 'LIMITS',
      title: 'SQUAD COMPOSITION LIMITS',
      desc: 'Franchises must draft between 18 to 25 players, with a hard maximum of 8 overseas cricketers per team.',
      color: '#FFC94A',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Auction Rules"
    >
      <div className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md" onClick={handleClose} />

      <div className="relative w-full sm:max-w-2xl game-card-elevated rounded-t-3xl sm:rounded-3xl p-5 sm:p-7 z-10 text-left border-t-2 sm:border-2 border-[#38BDF8]/45 shadow-[0_20px_60px_rgba(0,0,0,0.85)] max-h-[90dvh] overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          onMouseEnter={handleHover}
          aria-label="Close Auction Rules"
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/[0.04] border border-white/15 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.1] hover:border-white/25 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FFC94A] animate-pulse" />
          <span className="font-game text-xs font-black tracking-widest text-[#FFC94A] uppercase">
            PROTOTYPE RULES
          </span>
        </div>
        <h3 className="font-display text-4xl sm:text-5xl text-white tracking-wide uppercase leading-none mb-1">
          GAME RULES
        </h3>
        <p className="text-xs sm:text-sm text-[#FFC94A] font-medium mb-5">
          Configurable auction house regulations for fair and thrilling arcade competition.
        </p>

        {/* Rules List */}
        <div className="space-y-3 mb-6">
          {rules.map((r, i) => (
            <div
              key={i}
              className="bg-[#071B35]/90 border border-white/15 rounded-2xl p-3.5 flex items-start gap-3.5 hover:border-white/35 transition-colors"
            >
              <span
                className="font-game font-black text-[10px] tracking-wider px-2 py-1 rounded-lg shrink-0 mt-0.5 border"
                style={{
                  backgroundColor: `${r.color}20`,
                  color: r.color,
                  borderColor: `${r.color}50`,
                }}
              >
                {r.badge}
              </span>
              <div>
                <h4 className="font-game font-black text-xs sm:text-sm text-white uppercase tracking-wide mb-0.5">
                  {r.title}
                </h4>
                <p className="text-xs text-white/75 leading-relaxed">{r.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Notice */}
        <p className="text-[11px] text-white/50 italic mb-4">
          * Note: Values and rules shown are simulated arcade game mechanics and not official IPL regulations.
        </p>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleClose}
            onMouseEnter={handleHover}
            className="stadium-btn-tier3 px-5 uppercase"
          >
            Got It, Close Rules
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 3. PLAY NOW / ROOM SETUP MODAL
// ==========================================
interface SetupRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'create' | 'join';
}

export function SetupRoomModal({
  isOpen,
  onClose,
  initialMode = 'create',
}: SetupRoomModalProps) {
  if (!isOpen) return null;
  return (
    <SetupRoomModalContent
      key={initialMode}
      onClose={onClose}
      initialMode={initialMode}
    />
  );
}

function SetupRoomModalContent({
  onClose,
  initialMode,
}: {
  onClose: () => void;
  initialMode: 'create' | 'join';
}) {
  const router = useRouter();
  const { playSound, unlockAudio } = useAudio();
  const [mode, setMode] = useState<'create' | 'join'>(initialMode);
  const [playerName, setPlayerName] = useState('');
  const [roomName, setRoomName] = useState('Premier Clash 2026');
  const [roomCode, setRoomCode] = useState('');
  const [selectedFranchiseId, setSelectedFranchiseId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        playSound('button-click');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSubmitting, onClose, playSound]);

  const handleClose = () => {
    if (isSubmitting) return;
    playSound('button-click');
    onClose();
  };

  const handleHover = () => {
    playSound('button-hover');
  };

  const handleSelectFranchise = (id: string) => {
    playSound('selection');
    setSelectedFranchiseId((prev) => (prev === id ? '' : id));
  };

  const handleToggleMode = (newMode: 'create' | 'join') => {
    playSound('button-click');
    setErrorMessage(null);
    setMode(newMode);
  };

  const handleEnterLobby = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    unlockAudio();
    setErrorMessage(null);

    const trimmedName = playerName.trim();
    if (trimmedName.length < 2) {
      playSound('error');
      setErrorMessage('Username must be at least 2 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'create') {
        const trimmedRoom = roomName.trim() || 'Premier Clash 2026';
        const res = await createRoomApi({
          hostName: trimmedName,
          roomName: trimmedRoom,
          maxParticipants: 10,
          purse: INITIAL_PURSE_CRORES,
          minSquad: 15,
          maxSquad: 25,
          timerSeconds: DEFAULT_TIMER_SECONDS,
          bidIncrement: 0.1,
          ...(selectedFranchiseId ? { franchiseId: selectedFranchiseId } : {}),
        });
        playSound('room-created');
        onClose();
        router.push(`/lobby/${res.room.code}`);
      } else {
        const cleanedCode = roomCode.trim().toUpperCase().replace(/^#/, '');
        if (cleanedCode.length < 4) {
          playSound('error');
          setErrorMessage('Please enter a valid room invitation code.');
          setIsSubmitting(false);
          return;
        }
        const res = await joinRoomApi({
          code: cleanedCode,
          displayName: trimmedName,
        });
        playSound('room-joined');
        onClose();
        router.push(`/lobby/${res.room.code}`);
      }
    } catch (err) {
      playSound('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to enter room lobby.'
      );
      setIsSubmitting(false);
    }
  };

  const selectedFranchise = getFranchiseById(selectedFranchiseId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Create or Join Room"
      data-testid="setup-room-modal"
    >
      <div className="fixed inset-0 bg-[#050E1D]/90 backdrop-blur-md" onClick={handleClose} />

      <div className="relative w-full sm:max-w-2xl game-card-elevated rounded-t-3xl sm:rounded-3xl p-5 sm:p-7 z-10 text-left border-t-2 sm:border-2 border-[#C7F36B]/50 shadow-[0_20px_70px_rgba(0,0,0,0.9)] max-h-[92dvh] overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          onMouseEnter={handleHover}
          aria-label="Close Create or Join Room"
          className="absolute top-4 right-4 sm:top-5 sm:right-5 w-9 h-9 rounded-xl bg-white/[0.04] border border-white/15 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.1] hover:border-white/25 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-2 mb-1.5">
          <span className="w-2 h-2 rounded-full bg-[#C7F36B] animate-pulse" />
          <span className="font-game text-xs font-black tracking-widest text-[#C7F36B] uppercase">
            MULTIPLAYER SETUP
          </span>
        </div>
        <h3 className="font-display text-4xl sm:text-5xl text-white tracking-wide uppercase leading-none mb-2">
          CREATE OR JOIN ROOM
        </h3>
        <p className="text-xs sm:text-sm text-[#38BDF8] font-medium mb-5 leading-relaxed">
          Enter your username, join the lobby, review player sets &amp; auction rules, and launch when ready.
        </p>

        {/* Mode Toggle (Create vs Join) */}
        <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#071426] rounded-2xl border border-white/12 mb-5">
          <button
            type="button"
            onClick={() => handleToggleMode('create')}
            onMouseEnter={handleHover}
            aria-pressed={mode === 'create'}
            data-testid="setup-mode-create"
            className={`py-2.5 px-3 rounded-xl font-game font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer border ${
              mode === 'create'
                ? 'bg-[#C7F36B] text-[#070E1A] border-[#DCF996] shadow-[0_6px_18px_rgba(199,243,107,0.28)]'
                : 'text-slate-300 border-transparent hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            CREATE ROOM
          </button>
          <button
            type="button"
            onClick={() => handleToggleMode('join')}
            onMouseEnter={handleHover}
            aria-pressed={mode === 'join'}
            data-testid="setup-mode-join"
            className={`py-2.5 px-3 rounded-xl font-game font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer border ${
              mode === 'join'
                ? 'bg-[#0F1E36] text-[#F8FAFC] border-[#38BDF8]/70 shadow-[0_6px_18px_rgba(56,189,248,0.22)]'
                : 'text-slate-300 border-transparent hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <Users className="w-4 h-4" />
            JOIN ROOM
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-[#FF5D68]/20 border border-[#FF5D68]/50 text-[#FF5D68] text-xs font-game font-bold flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleEnterLobby} className="space-y-5">
          {/* Form Inputs Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Player Tag */}
            <div>
              <label className="block font-game text-[11px] font-black uppercase text-white/70 mb-1.5 tracking-wider">
                YOUR USERNAME
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={30}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="e.g. AuctioneerPro"
                className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-3.5 py-2.5 font-game font-bold text-white text-sm focus:border-[#B8F34A] outline-none transition-colors"
              />
            </div>

            {mode === 'create' ? (
              <div>
                <label className="block font-game text-[11px] font-black uppercase text-white/70 mb-1 tracking-wider">
                  ROOM NAME
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="e.g. Premier Clash 2026"
                  className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-3.5 py-2.5 font-game font-bold text-white text-sm focus:border-[#B8F34A] outline-none transition-colors"
                />
              </div>
            ) : (
              <div>
                <label className="block font-game text-[11px] font-black uppercase text-white/70 mb-1 tracking-wider">
                  ROOM INVITATION CODE
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={12}
                  value={roomCode}
                  onChange={(e) =>
                    setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  placeholder="e.g. K7M9P2X4"
                  className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-3.5 py-2.5 font-numbers font-black text-[#FFC94A] text-sm tracking-wider uppercase focus:border-[#FFC94A] outline-none transition-colors"
                />
              </div>
            )}
          </div>

          {/* Optional Host Franchise Selection (Create mode; Join selects in lobby) */}
          {mode === 'create' && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="font-game text-[11px] font-black uppercase text-white/80 tracking-wider">
                  FRANCHISE (OPTIONAL NOW — OR PICK IN LOBBY)
                </label>
                <span className="font-game text-xs font-black text-[#B8F34A]">
                  {selectedFranchise ? `SELECTED: ${selectedFranchise.shortName}` : 'PICK IN LOBBY'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 max-h-52 overflow-y-auto p-2 bg-[#071B35]/70 rounded-2xl border border-white/15">
                {FRANCHISE_CATALOG.map((f) => {
                  const isSelected = f.id === selectedFranchiseId;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSelectFranchise(f.id)}
                      onMouseEnter={handleHover}
                      className={`p-2.5 rounded-xl border-2 transition-all flex flex-col items-center text-center cursor-pointer relative ${
                        isSelected
                          ? 'bg-white/10 shadow-[0_0_15px_rgba(184,243,74,0.3)] scale-[1.02]'
                          : 'border-white/10 hover:border-white/30 bg-[#071B35]'
                      }`}
                      style={isSelected ? { borderColor: f.primaryColor } : undefined}
                    >
                      <FranchiseBadge
                        shortName={f.shortName}
                        primaryColor={f.primaryColor}
                        secondaryColor={f.secondaryColor}
                        textColor={f.textColor}
                        size="sm"
                        isActive={isSelected}
                      />
                      <span className="font-game font-black text-[11px] text-white mt-1.5 truncate max-w-full">
                        {f.shortName}
                      </span>
                      <span className="font-numbers text-[9px] text-[#35C5E8]">
                        {formatCrores(INITIAL_PURSE_CRORES)}
                      </span>
                      {isSelected && (
                        <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#B8F34A] text-[#071B35] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Button: CREATE/JOIN & ENTER LOBBY */}
          <button
            type="submit"
            disabled={isSubmitting}
            onMouseEnter={handleHover}
            className="stadium-btn-tier1 w-full text-sm sm:text-base flex items-center justify-center gap-2.5"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 text-[#070E1A] animate-spin" />
                <span>{mode === 'create' ? 'CREATING ROOM...' : 'JOINING ROOM...'}</span>
              </>
            ) : (
              <>
                <Gavel className="w-5 h-5 text-[#070E1A]" />
                <span>
                  {mode === 'create' ? 'CREATE ROOM & ENTER LOBBY' : 'JOIN LOBBY'}
                </span>
                <ArrowRight className="w-5 h-5 text-[#070E1A]" />
              </>
            )}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          <Link
            href="/rooms"
            onClick={onClose}
            className="stadium-btn-tier3"
          >
            Advanced Room Settings →
          </Link>
          <Link
            href="/single-player"
            onClick={onClose}
            className="stadium-btn-tier3"
          >
            Play vs AI →
          </Link>
        </div>
      </div>
    </div>
  );
}
