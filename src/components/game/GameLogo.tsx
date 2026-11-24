'use client';

import React from 'react';

interface GameLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export function GameLogo({ size = 'md', showTagline = true }: GameLogoProps) {
  const isLarge = size === 'lg';
  const isSmall = size === 'sm';

  return (
    <div className="flex flex-col items-center justify-center select-none text-center">
      {/* 3D Gaming Logo Box */}
      <div className="relative inline-flex items-center justify-center gap-2 sm:gap-3">
        {/* Decorative Golden Gavel & Cricket Ball */}
        <div className={`relative ${isLarge ? 'w-10 h-10 sm:w-12 sm:h-12' : isSmall ? 'w-6 h-6' : 'w-8 h-8'} rounded-xl bg-gradient-to-tr from-[#FF8138] via-[#FFC94A] to-[#B8F34A] p-0.5 border-2 border-white shadow-[0_4px_12px_rgba(255,129,56,0.5)] flex items-center justify-center rotate-[-6deg]`}>
          <svg viewBox="0 0 24 24" className="w-full h-full fill-none stroke-[#071B35] stroke-2 stroke-linecap-round stroke-linejoin-round">
            <path d="M14 13l5 5m-4.5-4.5L18 10l-4-4-3.5 3.5 4 4z" fill="#071B35" />
            <circle cx="8" cy="16" r="4" fill="#FF8138" stroke="#FFFFFF" strokeWidth="1.5" />
            <path d="M6 14 Q8 16 10 18" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="1,1" />
          </svg>
        </div>

        {/* Brand Text */}
        <div className="flex items-baseline gap-1.5 sm:gap-2">
          <span
            className={`font-display tracking-tight uppercase leading-none ${
              isLarge
                ? 'text-5xl sm:text-7xl md:text-8xl'
                : isSmall
                ? 'text-2xl sm:text-3xl'
                : 'text-3xl sm:text-4xl'
            } text-transparent bg-clip-text bg-gradient-to-b from-[#FFFFFF] via-[#FFC94A] to-[#FF8138] drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)]`}
            style={{
              WebkitTextStroke: isLarge ? '2.5px #071B35' : '1.5px #071B35',
            }}
          >
            IPL
          </span>
          <span
            className={`font-display tracking-tight uppercase leading-none ${
              isLarge
                ? 'text-5xl sm:text-7xl md:text-8xl'
                : isSmall
                ? 'text-2xl sm:text-3xl'
                : 'text-3xl sm:text-4xl'
            } text-transparent bg-clip-text bg-gradient-to-b from-[#B8F34A] via-[#85DD11] to-[#35C5E8] drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)]`}
            style={{
              WebkitTextStroke: isLarge ? '2.5px #071B35' : '1.5px #071B35',
            }}
          >
            BID WARS
          </span>
        </div>
      </div>

      {/* Tagline Pill */}
      {showTagline && (
        <div className="mt-1 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#071B35]/90 border border-[#B8F34A]/50 shadow-[0_2px_10px_rgba(184,243,74,0.3)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B8F34A] animate-pulse" />
          <span className="font-game font-black text-[10px] sm:text-xs tracking-widest text-[#B8F34A] uppercase">
            BUILD YOUR DREAM XI!
          </span>
        </div>
      )}
    </div>
  );
}
