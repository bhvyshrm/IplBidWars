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
      className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md z-50 animate-in fade-in slide-in-from-bottom-3 duration-300 pointer-events-auto landscape:hidden"
    >
      <div className="bg-[#141821]/95 backdrop-blur-md border border-[#C7F36B]/40 rounded-2xl p-4 shadow-[0_10px_35px_rgba(0,0,0,0.85)] flex items-center justify-between gap-3 text-left">
        {/* Animated Rotating Phone Icon */}
        <div className="w-11 h-11 rounded-xl bg-[#C7F36B]/15 border border-[#C7F36B]/30 flex items-center justify-center shrink-0">
          <svg
            className="w-6 h-6 text-[#C7F36B] animate-rotate-phone"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
            <path d="M12 18h.01" />
          </svg>
        </div>

        {/* Text Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B] animate-pulse" />
            <h4 className="text-xs font-black uppercase tracking-wider text-[#C7F36B]">
              ROTATE YOUR PHONE
            </h4>
          </div>
          <p className="text-[11px] text-[#F8FAFC] leading-snug mt-0.5">
            Turn your phone sideways for the best auction experience.
          </p>
        </div>

        {/* Dismiss Button */}
        <button
          onClick={handleDismiss}
          className="p-1.5 rounded-lg text-[#929BAA] hover:text-[#F8FAFC] hover:bg-[#1C2330] transition-colors shrink-0 cursor-pointer"
          aria-label="Dismiss orientation suggestion"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
