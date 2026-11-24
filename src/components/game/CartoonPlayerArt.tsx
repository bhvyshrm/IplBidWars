'use client';

import React from 'react';
import { PlayerRole } from '@/lib/types';

interface CartoonPlayerArtProps {
  name: string;
  role: PlayerRole;
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg' | 'hero';
  isOverseas?: boolean;
}

export function CartoonPlayerArt({
  name,
  role,
  accentColor = '#FF8138',
  size = 'hero',
  isOverseas = false,
}: CartoonPlayerArtProps) {
  // Hash name to get consistent hair/facial features
  const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const skinTones = ['#F5CBA7', '#E0AC69', '#C68642', '#8D5524', '#FCD7B0'];
  const skin = skinTones[hash % skinTones.length];
  const hairColors = ['#1A1A1A', '#2C1D11', '#111827', '#3E2723'];
  const hair = hairColors[(hash >> 2) % hairColors.length];
  const hasBeard = hash % 2 === 0;

  const sizeClasses = {
    sm: 'w-14 h-16',
    md: 'w-24 h-28',
    lg: 'w-36 h-40',
    hero: 'w-56 h-64 sm:w-64 sm:h-72',
  }[size];

  return (
    <div className={`relative ${sizeClasses} flex items-center justify-center select-none`}>
      <svg
        viewBox="0 0 200 230"
        className="w-full h-full drop-shadow-[0_12px_24px_rgba(0,0,0,0.6)]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`grad-jersey-${hash}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accentColor} />
            <stop offset="100%" stopColor="#071B35" />
          </linearGradient>
          <linearGradient id={`grad-glow-${hash}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#35C5E8" stopOpacity="0.4" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
          <filter id={`shadow-${hash}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000000" floodOpacity="0.5" />
          </filter>
        </defs>

        {/* Aura Background Glow */}
        <circle cx="100" cy="115" r="90" fill={`url(#grad-glow-${hash})`} />

        {/* Stadium light rays behind avatar */}
        <path d="M100 15 L85 100 L115 100 Z" fill="#FFFFFF" opacity="0.12" />
        <path d="M45 40 L95 105 L105 115 Z" fill="#B8F34A" opacity="0.1" />
        <path d="M155 40 L105 105 L95 115 Z" fill="#FFC94A" opacity="0.1" />

        {/* Shoulders & Jersey */}
        <path
          d="M30 220 Q50 155 100 155 Q150 155 170 220 Z"
          fill={`url(#grad-jersey-${hash})`}
          stroke="#FFFFFF"
          strokeWidth="3"
        />

        {/* Jersey V-Neck & Trim */}
        <path d="M78 155 L100 190 L122 155 Z" fill="#071B35" />
        <path d="M82 155 L100 185 L118 155" stroke="#B8F34A" strokeWidth="3" fill="none" />

        {/* Dynamic Jersey Stripes */}
        <path d="M48 190 Q65 170 80 185" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
        <path d="M152 190 Q135 170 120 185" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.7" />

        {/* Neck */}
        <rect x="86" y="125" width="28" height="35" rx="6" fill={skin} stroke="#071B35" strokeWidth="2.5" />
        {/* Neck Shadow */}
        <path d="M86 138 Q100 148 114 138 L114 145 Q100 152 86 145 Z" fill="rgba(0,0,0,0.18)" />

        {/* Head / Face */}
        <path
          d="M65 85 C65 52 75 42 100 42 C125 42 135 52 135 85 C135 120 122 138 100 138 C78 138 65 120 65 85 Z"
          fill={skin}
          stroke="#071B35"
          strokeWidth="3.5"
          filter={`url(#shadow-${hash})`}
        />

        {/* Ears */}
        <ellipse cx="64" cy="90" rx="7" ry="11" fill={skin} stroke="#071B35" strokeWidth="2.5" />
        <ellipse cx="136" cy="90" rx="7" ry="11" fill={skin} stroke="#071B35" strokeWidth="2.5" />

        {/* Hair - Stylish Arcade Quiff / Helmet */}
        {role === 'Batter' || role === 'Wicketkeeper' ? (
          // Helmet Style or Modern Cricket Cap
          <g>
            <path
              d="M60 76 C58 35 80 20 100 20 C120 20 142 35 140 76 C130 52 115 46 100 46 C85 46 70 52 60 76 Z"
              fill={hair}
            />
            {/* Athletic Sweatband / Hairband */}
            <path
              d="M63 68 Q100 58 137 68 L136 78 Q100 68 64 78 Z"
              fill={accentColor}
              stroke="#071B35"
              strokeWidth="2.5"
            />
          </g>
        ) : (
          // Bowler / All-Rounder Cool Spikes
          <path
            d="M58 72 C55 42 70 25 100 22 C130 25 145 42 142 72 C132 50 118 44 100 44 C82 44 68 50 58 72 Z"
            fill={hair}
          />
        )}

        {/* Eyebrows */}
        <path d="M74 74 Q85 70 93 75" stroke="#1A1A1A" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M107 75 Q115 70 126 74" stroke="#1A1A1A" strokeWidth="4" strokeLinecap="round" fill="none" />

        {/* Eyes (Arcade Stylized) */}
        <ellipse cx="84" cy="85" rx="6" ry="7" fill="#FFFFFF" stroke="#071B35" strokeWidth="2" />
        <circle cx="85" cy="85" r="3.5" fill="#1A1A1A" />
        <circle cx="86.5" cy="83.5" r="1.5" fill="#FFFFFF" />

        <ellipse cx="116" cy="85" rx="6" ry="7" fill="#FFFFFF" stroke="#071B35" strokeWidth="2" />
        <circle cx="115" cy="85" r="3.5" fill="#1A1A1A" />
        <circle cx="116.5" cy="83.5" r="1.5" fill="#FFFFFF" />

        {/* Nose */}
        <path d="M100 84 L97 97 L103 97" stroke="#9A6136" strokeWidth="2.5" strokeLinecap="round" fill="none" />

        {/* Mouth - Confident Game Smile */}
        <path d="M88 108 Q100 120 112 108" stroke="#1A1A1A" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M92 110 Q100 118 108 110" fill="#FFFFFF" opacity="0.9" />

        {/* Beard / Stubble if applicable */}
        {hasBeard && (
          <path
            d="M72 96 C72 125 82 135 100 135 C118 135 128 125 128 96 C124 104 118 110 114 114 C100 120 86 114 72 96 Z"
            fill="rgba(0,0,0,0.18)"
          />
        )}

        {/* Cheeks / Game Shine */}
        <ellipse cx="76" cy="97" rx="5" ry="3" fill="#FF8138" opacity="0.35" />
        <ellipse cx="124" cy="97" rx="5" ry="3" fill="#FF8138" opacity="0.35" />

        {/* Overseas Jet/Globe Icon */}
        {isOverseas && (
          <g transform="translate(148, 48)">
            <circle cx="12" cy="12" r="10" fill="#35C5E8" stroke="#071B35" strokeWidth="2" />
            <path d="M6 12 L18 12 M12 6 C15 9 15 15 12 18 C9 15 9 9 12 6 Z" stroke="#071B35" strokeWidth="1.5" fill="none" />
          </g>
        )}

        {/* Cricket Accessory Badge (Bat for Batter, Ball for Bowler, Gloves for WK, Lightning for All-Rounder) */}
        {role === 'Batter' && (
          <g transform="translate(142, 125) rotate(-25)">
            <rect x="0" y="0" width="12" height="60" rx="3" fill="#E8B878" stroke="#071B35" strokeWidth="2" />
            <rect x="2" y="38" width="8" height="22" rx="2" fill="#FF8138" />
            <rect x="4" y="-12" width="4" height="15" rx="1" fill="#FFFFFF" stroke="#071B35" strokeWidth="1.5" />
          </g>
        )}
        {role === 'Bowler' && (
          <g transform="translate(24, 150)">
            <circle cx="16" cy="16" r="16" fill="#DC2626" stroke="#071B35" strokeWidth="2.5" />
            <path d="M4 16 Q16 6 28 16 Q16 26 4 16" stroke="#FFFFFF" strokeWidth="2.5" fill="none" strokeDasharray="2,2" />
            <circle cx="11" cy="10" r="3" fill="#FFFFFF" opacity="0.5" />
          </g>
        )}
        {role === 'Wicketkeeper' && (
          <g transform="translate(24, 145)">
            <path d="M6 10 C6 2 24 2 24 10 L26 26 C26 32 4 32 4 26 Z" fill="#B8F34A" stroke="#071B35" strokeWidth="2.5" />
            <circle cx="15" cy="18" r="4" fill="#071B35" />
          </g>
        )}
        {role === 'All-Rounder' && (
          <g transform="translate(26, 145)">
            <circle cx="14" cy="14" r="14" fill="#FFC94A" stroke="#071B35" strokeWidth="2" />
            <path d="M14 4 L8 16 L14 16 L12 24 L20 12 L14 12 Z" fill="#071B35" />
          </g>
        )}
      </svg>
    </div>
  );
}
