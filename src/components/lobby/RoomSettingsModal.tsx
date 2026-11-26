'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Sliders,
  Coins,
  Clock,
  Shield,
  Users,
  TrendingUp,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { UpdateRoomSettingsInput } from '@/lib/validation/rooms';
import { useAudio } from '@/context/AudioContext';

interface RoomSettingsModalProps {
  isOpen: boolean;
  room: PublicRoomSnapshot;
  isSaving: boolean;
  onClose: () => void;
  onSave: (updates: UpdateRoomSettingsInput) => Promise<void>;
}

export function RoomSettingsModal({
  isOpen,
  room,
  isSaving,
  onClose,
  onSave,
}: RoomSettingsModalProps) {
  const { playSound } = useAudio();
  const [name, setName] = useState(room.name);
  const [maxParticipants, setMaxParticipants] = useState(room.maxParticipants);
  const [purse, setPurse] = useState(room.purse);
  const [minSquad, setMinSquad] = useState(room.minSquad);
  const [maxSquad, setMaxSquad] = useState(room.maxSquad);
  const [timerSeconds, setTimerSeconds] = useState(room.timerSeconds);
  const [bidIncrement, setBidIncrement] = useState(room.bidIncrement);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(room.name);
      setMaxParticipants(room.maxParticipants);
      setPurse(room.purse);
      setMinSquad(room.minSquad);
      setMaxSquad(room.maxSquad);
      setTimerSeconds(room.timerSeconds);
      setBidIncrement(room.bidIncrement);
      setLocalError(null);
    }
  }, [isOpen, room]);

  if (!isOpen) return null;

  const minAllowedParticipants = Math.max(2, room.participants.length);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (name.trim().length < 2) {
      playSound('error');
      setLocalError('Room name must be at least 2 characters.');
      return;
    }
    if (minSquad >= maxSquad) {
      playSound('error');
      setLocalError('Maximum squad size must be greater than minimum squad size.');
      return;
    }
    if (maxParticipants < minAllowedParticipants) {
      playSound('error');
      setLocalError(
        `Maximum participants cannot be below current managers (${minAllowedParticipants}).`
      );
      return;
    }

    try {
      await onSave({
        name: name.trim(),
        maxParticipants,
        purse,
        minSquad,
        maxSquad,
        timerSeconds,
        bidIncrement,
      });
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Failed to update settings.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div
        className="fixed inset-0 bg-[#071B35]/85 backdrop-blur-md"
        onClick={onClose}
      />

      <div className="relative w-full max-w-xl game-card-elevated p-6 sm:p-7 z-10 border-2 border-[#35C5E8]/60 shadow-[0_20px_60px_rgba(0,0,0,0.9)] max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={() => {
            playSound('button-click');
            onClose();
          }}
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#071B35] border border-white/20 flex items-center justify-center text-white/70 hover:text-white hover:border-[#FF8138] transition-colors cursor-pointer"
          aria-label="Close room settings"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <Sliders className="w-4 h-4 text-[#35C5E8]" />
          <span className="font-game text-xs font-black tracking-widest text-[#35C5E8] uppercase">
            HOST CONFIGURATION
          </span>
        </div>
        <h3 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide mb-1">
          UPDATE ROOM SETTINGS
        </h3>
        <p className="text-xs text-white/60 mb-5">
          Changes apply live for all managers. Updating rules resets non-host ready flags for review.
        </p>

        {localError && (
          <div className="mb-4 p-3 rounded-xl bg-[#FF5D68]/20 border border-[#FF5D68]/50 text-[#FF5D68] text-xs font-game font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{localError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-game text-[11px] font-black uppercase text-white/80 mb-1.5">
              ROOM NAME
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#071B35] border-2 border-white/20 rounded-xl px-4 py-2.5 font-game font-bold text-white text-sm focus:border-[#35C5E8] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[#FFC94A]" />
                  <span>PURSE</span>
                </span>
                <span className="font-numbers font-black text-sm text-[#B8F34A]">
                  ₹{purse} Cr
                </span>
              </div>
              <input
                type="range"
                min="60"
                max="200"
                step="10"
                value={purse}
                onChange={(e) => setPurse(Number(e.target.value))}
                className="w-full accent-[#B8F34A] bg-white/10 h-2 rounded-lg cursor-pointer"
              />
            </div>

            <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#35C5E8]" />
                  <span>MAX MANAGERS</span>
                </span>
                <span className="font-numbers font-black text-sm text-[#35C5E8]">
                  {maxParticipants}
                </span>
              </div>
              <input
                type="range"
                min={minAllowedParticipants}
                max={10}
                step={1}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
                className="w-full accent-[#35C5E8] bg-white/10 h-2 rounded-lg cursor-pointer"
              />
            </div>

            <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#35C5E8]" />
                  <span>TIMER</span>
                </span>
                <span className="font-numbers font-black text-sm text-[#35C5E8]">
                  {timerSeconds}s
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[10, 15, 20, 30].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      playSound('button-click');
                      setTimerSeconds(t);
                    }}
                    className={`py-1.5 rounded-xl font-game font-black text-xs border cursor-pointer ${
                      timerSeconds === t
                        ? 'bg-[#35C5E8] text-[#071B35] border-white'
                        : 'bg-[#071B35] text-white/70 border-white/10'
                    }`}
                  >
                    {t}s
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#FF8138]" />
                  <span>SQUAD</span>
                </span>
                <span className="font-numbers font-black text-xs text-[#FFC94A]">
                  {minSquad} – {maxSquad}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMinSquad(Math.max(11, minSquad - 1))}
                    className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                  >
                    -
                  </button>
                  <span className="font-numbers font-black text-sm">{minSquad}</span>
                  <button
                    type="button"
                    onClick={() => setMinSquad(Math.min(maxSquad - 1, minSquad + 1))}
                    className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
                <div className="flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMaxSquad(Math.max(minSquad + 1, maxSquad - 1))}
                    className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                  >
                    -
                  </button>
                  <span className="font-numbers font-black text-sm">{maxSquad}</span>
                  <button
                    type="button"
                    onClick={() => setMaxSquad(Math.min(30, maxSquad + 1))}
                    className="w-7 h-7 rounded-lg bg-[#071B35] border border-white/20 text-white font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#071B35]/80 border border-white/15 rounded-2xl p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="font-game text-xs font-black uppercase text-white/80 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-[#B8F34A]" />
                <span>BID INCREMENT</span>
              </span>
              <span className="font-numbers font-black text-xs text-[#B8F34A]">
                +₹{bidIncrement >= 1 ? `${bidIncrement} Cr` : `${Math.round(bidIncrement * 100)} L`}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: '+25 L', val: 0.25 },
                { label: '+50 L', val: 0.5 },
                { label: '+1.0 Cr', val: 1.0 },
              ].map((inc) => (
                <button
                  key={inc.val}
                  type="button"
                  onClick={() => {
                    playSound('selection');
                    setBidIncrement(inc.val);
                  }}
                  className={`py-2 rounded-xl font-game font-black text-xs border cursor-pointer ${
                    bidIncrement === inc.val
                      ? 'bg-[#B8F34A] text-[#071B35] border-white'
                      : 'bg-[#071B35] text-white/70 border-white/10'
                  }`}
                >
                  {inc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="arcade-btn arcade-btn-dark px-5 py-2.5 text-xs"
            >
              CANCEL
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="arcade-btn arcade-btn-green px-6 py-2.5 text-xs flex items-center gap-2"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4 stroke-[3]" />
              )}
              <span>{isSaving ? 'SAVING...' : 'SAVE SETTINGS'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
