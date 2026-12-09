'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useAudio } from '@/context/AudioContext';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  accentColor?: string;
  maxWidthClass?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Mobile-first Bottom Sheet that slides up cleanly on portrait phones
 * and centers as an elevated modal on wider screens.
 */
export function BottomSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  accentColor = '#35C5E8',
  maxWidthClass = 'sm:max-w-lg',
  headerRight,
  children,
}: BottomSheetProps) {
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

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center sm:p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[#040D1B]/80 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={() => {
          playSound('button-click');
          onClose();
        }}
      />

      <div
        className={`relative z-10 w-full ${maxWidthClass} bg-[#071B35] border-t-2 sm:border-2 rounded-t-3xl sm:rounded-3xl shadow-[0_-16px_50px_rgba(0,0,0,0.85)] max-h-[88dvh] flex flex-col overflow-hidden animate-sheet-up pb-[env(safe-area-inset-bottom)]`}
        style={{ borderColor: `${accentColor}88` }}
      >
        {/* Mobile Drag Handle Indicator */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/12 bg-[#06152A] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide leading-none truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] font-game text-white/65 truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerRight}
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                onClose();
              }}
              className="w-9 h-9 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white hover:border-[#FF8138] flex items-center justify-center cursor-pointer transition-colors"
              aria-label={`Close ${title}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}
