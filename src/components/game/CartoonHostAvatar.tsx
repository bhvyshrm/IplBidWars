'use client';

import React from 'react';

interface CartoonHostAvatarProps {
  size?: 'sm' | 'md' | 'lg';
}

export function CartoonHostAvatar({ size = 'md' }: CartoonHostAvatarProps) {
  const sizeClasses = {
    sm: 'w-10 h-10',
    md: 'w-14 h-14',
    lg: 'w-20 h-20',
  }[size];

  return (
    <div className={`relative ${sizeClasses} rounded-2xl bg-gradient-to-b from-[#35C5E8] to-[#071B35] p-1 border-2 border-[#FFC94A] shadow-[0_4px_12px_rgba(0,0,0,0.5)] flex items-center justify-center shrink-0 overflow-hidden`}>
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="hostSuit" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#071B35" />
          </linearGradient>
        </defs>

        {/* Backdrop glow */}
        <circle cx="50" cy="50" r="45" fill="#35C5E8" opacity="0.15" />

        {/* Host Shoulders & Blazer */}
        <path d="M12 95 Q30 68 50 68 Q70 68 88 95 Z" fill="url(#hostSuit)" stroke="#FFC94A" strokeWidth="2" />
        {/* Shirt & Golden Tie */}
        <path d="M42 68 L50 84 L58 68 Z" fill="#FFFFFF" />
        <path d="M48 72 L52 72 L53 84 L50 88 L47 84 Z" fill="#FFC94A" />

        {/* Neck */}
        <rect x="44" y="55" width="12" height="15" rx="3" fill="#E0AC69" stroke="#071B35" strokeWidth="1.5" />

        {/* Head */}
        <circle cx="50" cy="40" r="20" fill="#E0AC69" stroke="#071B35" strokeWidth="2" />

        {/* Hair - Neat Auctioneer Side Part */}
        <path d="M30 38 C30 22 40 18 50 18 C62 18 70 24 70 36 C64 26 56 24 48 24 C40 24 34 28 30 38 Z" fill="#3E2723" />

        {/* Glasses (Auctioneer signature) */}
        <rect x="37" y="36" width="10" height="8" rx="2" fill="none" stroke="#071B35" strokeWidth="2" />
        <rect x="53" y="36" width="10" height="8" rx="2" fill="none" stroke="#071B35" strokeWidth="2" />
        <path d="M47 40 L53 40" stroke="#071B35" strokeWidth="2" />

        {/* Eyes behind glasses */}
        <circle cx="42" cy="40" r="2" fill="#071B35" />
        <circle cx="58" cy="40" r="2" fill="#071B35" />

        {/* Confident Smile */}
        <path d="M44 50 Q50 56 56 50" stroke="#071B35" strokeWidth="2" strokeLinecap="round" fill="none" />

        {/* Headset Mic */}
        <path d="M33 40 C32 50 36 54 44 54" stroke="#071B35" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <circle cx="44" cy="54" r="2.5" fill="#B8F34A" />

        {/* Golden Gavel held up */}
        <g transform="translate(68, 48) rotate(-20)">
          <rect x="-3" y="10" width="6" height="26" rx="2" fill="#C68642" stroke="#071B35" strokeWidth="1.5" />
          <rect x="-9" y="0" width="18" height="12" rx="3" fill="#FFC94A" stroke="#071B35" strokeWidth="2" />
          {/* Sparkle */}
          <path d="M0 -6 L2 -2 L6 0 L2 2 L0 6 L-2 2 L-6 0 L-2 -2 Z" fill="#B8F34A" />
        </g>
      </svg>
    </div>
  );
}
