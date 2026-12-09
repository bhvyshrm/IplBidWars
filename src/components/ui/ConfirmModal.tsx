'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useAudio } from '@/context/AudioContext';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = 'CONFIRM',
  cancelLabel = 'STAY HERE',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { playSound } = useAudio();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSound('button-click');
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel, playSound]);

  if (!isOpen) return null;

  const borderColor =
    tone === 'danger'
      ? 'border-[#FF5D68]/70'
      : tone === 'warning'
      ? 'border-[#FFC94A]/70'
      : 'border-[#35C5E8]/70';

  const confirmBtnClass =
    tone === 'danger'
      ? 'arcade-btn-orange'
      : tone === 'warning'
      ? 'arcade-btn-yellow'
      : 'arcade-btn-green';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[#040D1B]/85 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={() => {
          playSound('button-click');
          onCancel();
        }}
      />

      <div
        className={`relative z-10 w-full sm:max-w-md bg-[#071B35] border-t-2 sm:border-2 ${borderColor} rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-[0_-16px_60px_rgba(0,0,0,0.9)] animate-sheet-up pb-[max(1.25rem,env(safe-area-inset-bottom))]`}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#FF5D68]/15 border border-[#FF5D68]/45 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#FF5D68]" />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide leading-none">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onCancel();
            }}
            className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/70 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close confirmation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-white/80 font-medium leading-relaxed mb-5">
          {message}
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onCancel();
            }}
            className="arcade-btn arcade-btn-dark py-3 px-4 text-xs sm:text-sm min-h-[46px]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onConfirm();
            }}
            className={`arcade-btn ${confirmBtnClass} py-3 px-4 text-xs sm:text-sm min-h-[46px]`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
