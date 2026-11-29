'use client';

import React from 'react';
import {
  X,
  Play,
  ShieldAlert,
  Eye,
  Lock,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { SetOverviewSummary } from '@/lib/set-overview';

interface EnterSetConfirmModalProps {
  isOpen: boolean;
  set: SetOverviewSummary | null;
  mode: 'standalone' | 'lobby' | 'live' | 'demo';
  isHost: boolean;
  isSubmitting?: boolean;
  disabledReason?: string | null;
  onClose: () => void;
  onConfirmEnter: (setCode: string) => void;
}

export function EnterSetConfirmModal({
  isOpen,
  set,
  mode,
  isHost,
  isSubmitting = false,
  disabledReason = null,
  onClose,
  onConfirmEnter,
}: EnterSetConfirmModalProps) {
  if (!isOpen || !set) return null;

  const isCompleted = set.status === 'Completed';
  const processed = set.soldPlayers + set.unsoldPlayers;
  const blocked =
    isCompleted ||
    (mode !== 'standalone' && mode !== 'demo' && !isHost) ||
    Boolean(disabledReason);

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={`Confirm entering ${set.name}`}
    >
      <div
        className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md"
        onClick={() => !isSubmitting && onClose()}
      />

      <div className="relative z-10 w-full max-w-md game-card-elevated border-2 border-[#B8F34A]/60 p-5 sm:p-6 shadow-[0_24px_70px_rgba(0,0,0,0.9)]">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-xl bg-[#071B35] border border-white/20 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
          aria-label="Close confirmation"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-[#35C5E8] text-xs font-game font-black uppercase tracking-wider mb-1">
          <Play className="w-4 h-4" />
          <span>Enter Auction Set Confirmation</span>
        </div>

        <h3 className="font-display text-3xl text-white uppercase tracking-wide leading-tight mb-3">
          {set.name}
        </h3>

        {/* Set Summary Box */}
        <div className="bg-[#071B35] border border-white/15 rounded-2xl p-3.5 mb-3.5 space-y-2 text-xs font-game">
          <div className="flex items-center justify-between">
            <span className="text-white/60">Total Players</span>
            <span className="font-numbers font-black text-white">
              {set.totalPlayers} Players
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">Set Status</span>
            <span className="font-black text-[#35C5E8] uppercase">
              {set.status}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">Auction Progress</span>
            <span className="font-numbers font-bold text-[#B8F34A]">
              {processed}/{set.totalPlayers} Processed ({set.soldPlayers} Sold •{' '}
              {set.unsoldPlayers} Unsold • {set.pendingPlayers} Pending)
            </span>
          </div>
        </div>

        {/* Distinguish Preview vs Enter */}
        <div className="bg-[#35C5E8]/10 border border-[#35C5E8]/35 rounded-xl p-3 mb-4 text-[11px] font-game text-white/85 flex items-start gap-2">
          <Eye className="w-4 h-4 text-[#35C5E8] shrink-0 mt-0.5" />
          <span>
            <strong>Preview vs Enter:</strong> Browsing sets and clicking Next/Previous Set is read-only and never starts an auction. Confirming below enters{' '}
            <strong>Set {set.code}</strong> into the active auction flow.
          </span>
        </div>

        {/* Permission / Read-Only / Rule Guards */}
        {isCompleted ? (
          <div className="mb-4 p-3 rounded-xl bg-[#B8F34A]/15 border border-[#B8F34A]/40 text-xs font-game text-[#B8F34A] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Set {set.code} is already completed. You can inspect its sold and unsold results in read-only mode, but completed results cannot be modified.
            </span>
          </div>
        ) : mode !== 'standalone' && mode !== 'demo' && !isHost ? (
          <div className="mb-4 p-3 rounded-xl bg-[#FF8138]/15 border border-[#FF8138]/40 text-xs font-game text-[#FF8138] flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Only the authorized room host can start or enter an auction set. You may continue previewing sets freely.
            </span>
          </div>
        ) : disabledReason ? (
          <div className="mb-4 p-3 rounded-xl bg-[#FF8138]/15 border border-[#FF8138]/40 text-xs font-game text-[#FF8138] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{disabledReason}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="arcade-btn arcade-btn-dark px-4 py-2.5 text-xs"
          >
            Continue Previewing
          </button>

          <button
            type="button"
            disabled={blocked || isSubmitting}
            onClick={() => onConfirmEnter(set.code)}
            data-testid="confirm-enter-set-btn"
            className={`arcade-btn px-4 py-2.5 text-xs flex items-center gap-1.5 ${
              blocked
                ? 'bg-white/10 text-white/40 border-white/15 shadow-none cursor-not-allowed'
                : 'arcade-btn-green'
            }`}
          >
            {isSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isCompleted ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>
              {isSubmitting
                ? 'Entering...'
                : mode === 'standalone'
                ? 'Try Set in Demo Arena'
                : mode === 'lobby'
                ? `Start & Enter Set ${set.code}`
                : `Confirm & Enter Set ${set.code}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
