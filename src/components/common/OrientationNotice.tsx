'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export function OrientationNotice() {
  const [isVisible, setIsVisible] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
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

      // Ensure this only applies to mobile devices (small width and touch capability)
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const isMobileWidth = window.innerWidth <= 844;
      const isPortrait = window.innerHeight > window.innerWidth;

      // Only show on actual mobile devices in portrait orientation
      if (isTouch && isMobileWidth && isPortrait) {
        setIsVisible(true);
      } else {
        // Automatically hide when rotating to landscape or on desktop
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
  }, [isDismissed]);

  const handleDismiss = () => {
    setIsVisible(false);
    setIsDismissed(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('ipl_bidwars_orientation_dismissed', 'true');
    }
  };

  if (!isVisible || isDismissed) {
    return null;
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md z-50 animate-in fade-in slide-in-from-bottom-3 duration-300 pointer-events-auto"
    >
      <div className="bg-[#0D121B]/95 backdrop-blur-md border border-[#E5A93C]/40 rounded-xl p-3.5 shadow-[0_10px_35px_rgba(0,0,0,0.85)] flex items-center justify-between gap-3 text-left">
        {/* Animated Rotating Phone Icon */}
        <div className="w-10 h-10 rounded-lg bg-[#E5A93C]/10 border border-[#E5A93C]/30 flex items-center justify-center shrink-0">
          <svg
            className="w-5 h-5 text-[#F5BD47] animate-rotate-phone"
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
            <span className="w-1.5 h-1.5 rounded-full bg-[#E5A93C] animate-pulse" />
            <h4 className="text-xs font-black uppercase tracking-wider text-[#F5BD47]">
              ROTATE YOUR PHONE
            </h4>
          </div>
          <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
            For the best auction experience, turn your device sideways.
          </p>
        </div>

        {/* Dismiss Button */}
        <button
          onClick={handleDismiss}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          aria-label="Dismiss orientation suggestion"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
