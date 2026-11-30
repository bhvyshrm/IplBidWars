'use client';

import React, { useState } from 'react';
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
} from 'lucide-react';
import { INITIAL_FRANCHISES } from '@/lib/mock-data';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="fixed inset-0 bg-[#071B35]/85 backdrop-blur-md" onClick={onClose} />

      <div className="relative w-full max-w-xl game-card-elevated p-6 sm:p-8 z-10 text-left border-2 border-[#35C5E8]/60 shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
        {/* Close Button */}
        <button
          onClick={handleClose}
          onMouseEnter={handleHover}
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#071B35] border border-white/20 flex items-center justify-center text-white/70 hover:text-white hover:border-[#FF8138] transition-colors cursor-pointer"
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
          <span className="text-xs text-white/50 font-medium">Ready to test your bidding instinct?</span>
          <button
            onClick={handleOpenPlay}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-green px-6 py-2.5 text-sm w-full sm:w-auto"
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="fixed inset-0 bg-[#071B35]/85 backdrop-blur-md" onClick={handleClose} />

      <div className="relative w-full max-w-2xl game-card-elevated p-6 sm:p-8 z-10 text-left border-2 border-[#FFC94A]/60 shadow-[0_20px_60px_rgba(0,0,0,0.85)] max-h-[90vh] overflow-y-auto">
        {/* Close Button */}
        <button
          onClick={handleClose}
          onMouseEnter={handleHover}
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#071B35] border border-white/20 flex items-center justify-center text-white/70 hover:text-white hover:border-[#FF8138] transition-colors cursor-pointer"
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
            onClick={handleClose}
            onMouseEnter={handleHover}
            className="arcade-btn arcade-btn-dark px-6 py-2 text-xs uppercase"
          >
            GOT IT, CLOSE RULES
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
}

export function SetupRoomModal({ isOpen, onClose }: SetupRoomModalProps) {
  const router = useRouter();
  const { playSound, unlockAudio } = useAudio();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [playerName, setPlayerName] = useState('AuctioneerPro');
  const [roomCode, setRoomCode] = useState('BID2026');
  const [selectedFranchiseId, setSelectedFranchiseId] = useState('rcb');

  if (!isOpen) return null;

  const handleClose = () => {
    playSound('button-click');
    onClose();
  };

  const handleHover = () => {
    playSound('button-hover');
  };

  const handleSelectFranchise = (id: string) => {
    playSound('selection');
    setSelectedFranchiseId(id);
  };

  const handleToggleMode = (newMode: 'create' | 'join') => {
    playSound('button-click');
    setMode(newMode);
  };

  const handleEnterAuction = () => {
    unlockAudio();
    playSound('button-click');
    // Save selection in session storage
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(
        'ipl_bidwars_room',
        JSON.stringify({
          code: roomCode,
          playerName,
          selectedFranchiseId,
          isHost: mode === 'create',
          timestamp: Date.now(),
        })
      );
    }
    onClose();
    router.push('/auction/demo');
  };

  const selectedFranchise =
    INITIAL_FRANCHISES.find((f) => f.id === selectedFranchiseId) || INITIAL_FRANCHISES[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="fixed inset-0 bg-[#071B35]/90 backdrop-blur-md" onClick={onClose} />

      <div className="relative w-full max-w-2xl game-card-elevated p-5 sm:p-7 z-10 text-left border-2 border-[#B8F34A]/60 shadow-[0_20px_70px_rgba(0,0,0,0.9)] max-h-[92vh] overflow-y-auto">
        {/* Close Button */}
        <button
          onClick={handleClose}
          onMouseEnter={handleHover}
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#071B35] border border-white/20 flex items-center justify-center text-white/70 hover:text-white hover:border-[#FF8138] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#B8F34A] animate-ping" />
          <span className="font-game text-xs font-black tracking-widest text-[#B8F34A] uppercase">
            MATCH SETUP
          </span>
        </div>
        <h3 className="font-display text-4xl sm:text-5xl text-white tracking-wide uppercase leading-none mb-1">
          ENTER THE AUCTION
        </h3>
        <p className="text-xs sm:text-sm text-[#35C5E8] font-medium mb-4">
          Choose your franchise, enter your game tag, and step into the live auction arena.
        </p>

        {/* Mode Toggle (Create vs Join) */}
        <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#071B35] rounded-2xl border border-white/15 mb-4">
          <button
            type="button"
            onClick={() => handleToggleMode('create')}
            onMouseEnter={handleHover}
            className={`py-2 px-3 rounded-xl font-game font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
              mode === 'create'
                ? 'bg-gradient-to-r from-[#B8F34A] to-[#90DF1E] text-[#071B35] shadow-md'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            CREATE ROOM
          </button>
          <button
            type="button"
            onClick={() => handleToggleMode('join')}
            onMouseEnter={handleHover}
            className={`py-2 px-3 rounded-xl font-game font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
              mode === 'join'
                ? 'bg-gradient-to-r from-[#35C5E8] to-[#15A2C5] text-[#071B35] shadow-md'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            JOIN ROOM
          </button>
        </div>

        {/* Form Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-5">
          {/* Player Tag */}
          <div>
            <label className="block font-game text-[11px] font-black uppercase text-white/70 mb-1 tracking-wider">
              YOUR PLAYER NAME
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Enter name"
              className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-3.5 py-2.5 font-game font-bold text-white text-sm focus:border-[#B8F34A] outline-none transition-colors"
            />
          </div>

          {/* Room Code */}
          <div>
            <label className="block font-game text-[11px] font-black uppercase text-white/70 mb-1 tracking-wider">
              {mode === 'create' ? 'ROOM CODE (AUTO-GENERATED)' : 'ENTER 6-DIGIT ROOM CODE'}
            </label>
            <input
              type="text"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="e.g. BID2026"
              className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-3.5 py-2.5 font-numbers font-black text-[#FFC94A] text-sm tracking-wider uppercase focus:border-[#FFC94A] outline-none transition-colors"
            />
          </div>
        </div>

        {/* Franchise Selection Section */}
        <div className="mb-5">
          <div className="flex items-center justify-between mb-2">
            <label className="font-game text-[11px] font-black uppercase text-white/80 tracking-wider">
              PICK YOUR FRANCHISE (10 AVAILABLE)
            </label>
            <span className="font-game text-xs font-black text-[#B8F34A]">
              SELECTED: {selectedFranchise.name}
            </span>
          </div>

          {/* Horizontal scrollable / grid of 10 franchises */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 max-h-48 overflow-y-auto p-1 bg-[#071B35]/70 rounded-2xl border border-white/15">
            {INITIAL_FRANCHISES.map((f) => {
              const isSelected = f.id === selectedFranchiseId;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleSelectFranchise(f.id)}
                  onMouseEnter={handleHover}
                  className={`p-2.5 rounded-xl border-2 transition-all flex flex-col items-center text-center cursor-pointer relative ${
                    isSelected
                      ? 'border-[#B8F34A] bg-[#B8F34A]/15 shadow-[0_0_15px_rgba(184,243,74,0.3)] scale-[1.02]'
                      : 'border-white/10 hover:border-white/30 bg-[#071B35]'
                  }`}
                >
                  <FranchiseBadge
                    shortName={f.shortName}
                    primaryColor={f.primaryColor}
                    secondaryColor={f.secondaryColor}
                    size="sm"
                    isActive={isSelected}
                  />
                  <span className="font-game font-black text-[11px] text-white mt-1.5 truncate max-w-full">
                    {f.shortName}
                  </span>
                  <span className="font-numbers text-[9px] text-[#35C5E8]">
                    {formatCrores(f.purse)}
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

        {/* Selected Franchise Summary Bar */}
        <div className="bg-[#071B35] border border-white/15 rounded-2xl p-3 flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <FranchiseBadge
              shortName={selectedFranchise.shortName}
              primaryColor={selectedFranchise.primaryColor}
              secondaryColor={selectedFranchise.secondaryColor}
              size="md"
            />
            <div>
              <h4 className="font-game font-black text-xs sm:text-sm text-white uppercase">
                {selectedFranchise.name}
              </h4>
              <p className="text-[11px] text-white/60">
                Purse: <span className="text-[#B8F34A] font-bold">{formatCrores(selectedFranchise.purse)}</span> • Slots: 18-25
              </p>
            </div>
          </div>
          <span className="text-[10px] font-game font-bold uppercase text-[#FF8138] bg-[#FF8138]/10 border border-[#FF8138]/30 px-2.5 py-1 rounded-lg">
            READY TO BID
          </span>
        </div>

        {/* Action Button: ENTER AUCTION */}
        <button
          onClick={handleEnterAuction}
          onMouseEnter={handleHover}
          className="arcade-btn arcade-btn-green w-full py-3.5 text-base sm:text-lg flex items-center justify-center gap-3 tracking-wider shadow-[0_6px_0_#5E9911,0_12px_28px_rgba(184,243,74,0.45)]"
        >
          <Gavel className="w-5 h-5 text-[#071B35]" />
          <span>ENTER AUCTION ARENA</span>
          <ArrowRight className="w-5 h-5 text-[#071B35]" />
        </button>
      </div>
    </div>
  );
}
