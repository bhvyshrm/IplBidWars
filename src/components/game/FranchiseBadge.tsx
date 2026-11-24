'use client';

import React from 'react';

interface FranchiseBadgeProps {
  shortName: string;
  primaryColor?: string;
  secondaryColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isActive?: boolean;
}

export function FranchiseBadge({
  shortName,
  primaryColor = '#DC2626',
  secondaryColor = '#071B35',
  size = 'md',
  isActive = false,
}: FranchiseBadgeProps) {
  const sizeClasses = {
    xs: 'w-6 h-6 text-[9px]',
    sm: 'w-8 h-8 text-[11px]',
    md: 'w-10 h-10 text-xs',
    lg: 'w-14 h-14 text-sm font-black',
  }[size];

  return (
    <div
      className={`relative ${sizeClasses} rounded-xl font-game font-black tracking-wider flex items-center justify-center shrink-0 border-2 select-none shadow-md transition-all ${
        isActive
          ? 'scale-110 border-[#B8F34A] shadow-[0_0_15px_#B8F34A]'
          : 'border-white/25 hover:border-white/60'
      }`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
        color: '#FFFFFF',
      }}
    >
      <span className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)] uppercase">
        {shortName.slice(0, 3)}
      </span>
      {isActive && (
        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#B8F34A] rounded-full animate-ping" />
      )}
    </div>
  );
}
