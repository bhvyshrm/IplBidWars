'use client';

import React from 'react';
import { getReadableTextColor } from '@/lib/franchises';

interface FranchiseBadgeProps {
  shortName: string;
  primaryColor?: string;
  secondaryColor?: string;
  textColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isActive?: boolean;
}

export function FranchiseBadge({
  shortName,
  primaryColor = '#EC2028',
  secondaryColor = '#2B2A29',
  textColor,
  size = 'md',
  isActive = false,
}: FranchiseBadgeProps) {
  const isLong = shortName.trim().length >= 4;
  const sizeClasses = {
    xs: isLong ? 'w-7 h-6 text-[8px]' : 'w-6 h-6 text-[9px]',
    sm: isLong ? 'w-9 h-8 text-[9.5px]' : 'w-8 h-8 text-[11px]',
    md: isLong ? 'w-11 h-10 text-[10.5px]' : 'w-10 h-10 text-xs',
    lg: isLong ? 'w-14 h-14 text-xs font-black' : 'w-14 h-14 text-sm font-black',
  }[size];

  const resolvedTextColor = textColor || getReadableTextColor(primaryColor);

  return (
    <div
      className={`relative ${sizeClasses} rounded-xl font-game font-black tracking-wider flex items-center justify-center shrink-0 border-2 select-none shadow-md transition-all overflow-hidden ${
        isActive
          ? 'scale-105 shadow-[0_0_16px_rgba(255,255,255,0.35)]'
          : 'hover:brightness-110'
      }`}
      style={{
        backgroundColor: primaryColor,
        borderColor: secondaryColor,
        color: resolvedTextColor,
        boxShadow: isActive ? `0 0 16px ${secondaryColor}99` : undefined,
      }}
    >
      <span
        className="relative z-10 uppercase leading-none"
        style={
          resolvedTextColor === '#FFFFFF'
            ? { textShadow: '0 1px 2px rgba(0,0,0,0.65)' }
            : undefined
        }
      >
        {shortName.slice(0, 4)}
      </span>
      <span
        aria-hidden="true"
        className="absolute bottom-0 inset-x-0 h-1"
        style={{ backgroundColor: secondaryColor }}
      />
      {isActive && (
        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#B8F34A] rounded-full animate-ping z-20" />
      )}
    </div>
  );
}
