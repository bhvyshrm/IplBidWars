'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';

export function OrientationNotice() {
  const [isVisible, setIsVisible] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    // Only show on auction pages
    if (!pathname?.includes('/auction')) {
      setIsVisible(false);
      return;
    }

    // Check if dismissed in this session
    if (typeof window !== 'undefined') {
      const dismissed = sessionStorage.getItem('ipl_bidwars_orientation_dismissed') === 'true';
      if (dismissed) {
        setIsDismissed(true);
        return;
      }
    }

    const checkOrientation = () => {
      if (typeof window === 'undefined') return;

      // Small width and portrait aspect ratio
      const isMobileWidth = window.innerWidth <= 844;
      const isPortrait = window.innerHeight > window.innerWidth;

      if (isMobileWidth && isPortrait && pathname?.includes('/auction')) {
        setIsVisible(true);
      } else {
        // Automatically hide when phone rotates to landscape
        setIsVisible(false);
      }
    };

    checkOrientation();

    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, [isDismissed, pathname]);

  const handleDismiss = () => {
    setIsVisible(false);
    setIsDismissed(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('ipl_bidwars_orientation_dismissed', 'true');
    }
  };

  // Never render if not on auction page or if dismissed/invisible
  if (!pathname?.includes('/auction') || !isVisible || isDismissed) {
    return null;
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-3 sm:bottom-4 sm:left-auto sm:right-6 sm:max-w-md z-50 animate-in fade-in slide-in-from-bottom-3 duration-300 pointer-events-auto landscape:hidden select-none"
    >
      <div className="game-card p-3.5 border-2 border-[#B8F34A] shadow-[0_12px_40px_rgba(0,0,0,0.9)] flex items-center justify-between gap-3 text-left">
        {/* Animated Rotating Phone Icon */}
        <div className="w-11 h-11 rounded-2xl bg-[#B8F34A]/20 border-2 border-[#B8F34A] flex items-center justify-center shrink-0">
          <svg
            className="w-6 h-6 text-[#B8F34A] animate-rotate-phone"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect width="14" height="20" x="5" y="2" rx="3" ry="3" />
            <path d="M12 18h.01" />
          </svg>
        </div>

        {/* Text Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-ping" />
            <h4 className="font-game text-xs font-black uppercase tracking-wider text-[#B8F34A]">
              ROTATE FOR FULL ARENA
            </h4>
          </div>
          <p className="font-game text-[11px] text-white/90 leading-snug mt-0.5">
            Turn your phone to landscape mode to see the player stage, scoreboard, and bidding controls side-by-side—or dismiss to keep bidding in portrait.
          </p>
        </div>

        {/* Dismiss Button */}
        <button
          onClick={handleDismiss}
          className="w-8 h-8 rounded-xl bg-[#071B35] border border-white/20 text-white/70 hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          aria-label="Dismiss orientation suggestion"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
