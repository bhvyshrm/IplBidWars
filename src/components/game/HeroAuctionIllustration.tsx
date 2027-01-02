'use client';

import React, { useId } from 'react';

interface HeroAuctionIllustrationProps {
  compact?: boolean;
  className?: string;
}

/**
 * Original cricket stadium & auction gavel stage illustration.
 * Lightweight SVG crafted for crisp rendering on mobile portrait & desktop.
 */
export function HeroAuctionIllustration({
  compact = false,
  className,
}: HeroAuctionIllustrationProps) {
  const uid = useId().replace(/:/g, '');

  return (
    <div
      className={`relative w-full mx-auto select-none pointer-events-none ${
        className ??
        (compact ? 'max-w-[270px] h-[126px]' : 'max-w-[440px] h-[270px]')
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 440 260"
        className="w-full h-full drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id={`halo-${uid}`} cx="50%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#35C5E8" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#B8F34A" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#071B35" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`podium-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1B365D" />
            <stop offset="100%" stopColor="#09182E" />
          </linearGradient>
          <linearGradient id={`gold-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFE08F" />
            <stop offset="50%" stopColor="#FFC94A" />
            <stop offset="100%" stopColor="#FF8138" />
          </linearGradient>
          <linearGradient id={`pitch-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#14532D" />
            <stop offset="50%" stopColor="#22C55E" />
            <stop offset="100%" stopColor="#14532D" />
          </linearGradient>
        </defs>

        {/* Stadium Spotlight Halo */}
        <ellipse cx="220" cy="128" rx="195" ry="112" fill={`url(#halo-${uid})`} />

        {/* Floodlight Beams */}
        <path d="M55 24 L175 185 L125 195 Z" fill="#35C5E8" opacity="0.1" />
        <path d="M385 24 L265 185 L315 195 Z" fill="#B8F34A" opacity="0.1" />

        {/* Floodlight Towers */}
        <g>
          <path d="M46 84 L54 36 L60 36 L68 84" stroke="#35C5E8" strokeWidth="2" opacity="0.65" />
          <rect x="38" y="20" width="38" height="18" rx="5" fill="#071B35" stroke="#35C5E8" strokeWidth="2" />
          <circle cx="48" cy="29" r="3" fill="#FFFFFF" />
          <circle cx="57" cy="29" r="3" fill="#FFFFFF" />
          <circle cx="66" cy="29" r="3" fill="#FFFFFF" />
        </g>
        <g>
          <path d="M372 84 L380 36 L386 36 L394 84" stroke="#B8F34A" strokeWidth="2" opacity="0.65" />
          <rect x="364" y="20" width="38" height="18" rx="5" fill="#071B35" stroke="#B8F34A" strokeWidth="2" />
          <circle cx="374" cy="29" r="3" fill="#FFFFFF" />
          <circle cx="383" cy="29" r="3" fill="#FFFFFF" />
          <circle cx="392" cy="29" r="3" fill="#FFFFFF" />
        </g>

        {/* Stadium Bowl & Pitch Oval */}
        <ellipse cx="220" cy="208" rx="188" ry="34" fill="#0B203D" stroke="#35C5E8" strokeOpacity="0.45" strokeWidth="2" />
        <ellipse cx="220" cy="208" rx="150" ry="22" fill={`url(#pitch-${uid})`} fillOpacity="0.32" stroke="#B8F34A" strokeOpacity="0.4" strokeWidth="1.5" />

        {/* Left: Cricket Stumps */}
        <g transform="translate(88, 128)">
          <rect x="0" y="10" width="5" height="62" rx="2" fill="#FFE08F" stroke="#071B35" strokeWidth="1.5" />
          <rect x="12" y="10" width="5" height="62" rx="2" fill="#FFE08F" stroke="#071B35" strokeWidth="1.5" />
          <rect x="24" y="10" width="5" height="62" rx="2" fill="#FFE08F" stroke="#071B35" strokeWidth="1.5" />
          <rect x="-1" y="5" width="14" height="5" rx="2" fill="#FF8138" stroke="#071B35" strokeWidth="1.2" />
          <rect x="15" y="5" width="14" height="5" rx="2" fill="#FF8138" stroke="#071B35" strokeWidth="1.2" />
        </g>

        {/* Right: Cricket Bat & Ball */}
        <g transform="translate(314, 108) rotate(14)">
          <rect x="11" y="0" width="7" height="22" rx="2.5" fill="#B8F34A" stroke="#071B35" strokeWidth="2" />
          <rect x="5" y="20" width="19" height="66" rx="5" fill="#F3C98B" stroke="#071B35" strokeWidth="2.5" />
          <line x1="14.5" y1="26" x2="14.5" y2="80" stroke="#C8934A" strokeWidth="2" />
        </g>
        <g transform="translate(332, 168)">
          <circle cx="15" cy="15" r="15" fill="#DC2626" stroke="#071B35" strokeWidth="2.5" />
          <path d="M5 15 Q15 6 25 15 Q15 24 5 15" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="2.5,2" />
        </g>

        {/* Center: Auctioneer Podium & Oversized Gavel */}
        <g>
          {/* Podium Base */}
          <path d="M150 208 L164 146 L276 146 L290 208 Z" fill={`url(#podium-${uid})`} stroke="#35C5E8" strokeWidth="2.5" />
          <rect x="156" y="138" width="128" height="12" rx="5" fill="#10294B" stroke="#B8F34A" strokeWidth="2" />
          {/* ₹100 CR Crest on Podium */}
          <rect x="180" y="162" width="80" height="28" rx="8" fill="#071B35" stroke="#FFC94A" strokeWidth="2" />
          <text
            x="220"
            y="181"
            textAnchor="middle"
            fill="#B8F34A"
            fontSize="14"
            fontWeight="900"
            fontFamily="sans-serif"
          >
            ₹100 CR
          </text>

          {/* Striking Sound Block */}
          <ellipse cx="220" cy="136" rx="34" ry="7" fill="#FFC94A" stroke="#071B35" strokeWidth="2.2" />

          {/* Tilted Hero Auction Gavel */}
          <g transform="translate(222, 86) rotate(-26)">
            {/* Handle */}
            <rect x="-5" y="14" width="10" height="54" rx="4" fill="#F3C98B" stroke="#071B35" strokeWidth="2.5" />
            {/* Head */}
            <rect x="-28" y="-14" width="56" height="30" rx="8" fill={`url(#gold-${uid})`} stroke="#071B35" strokeWidth="3" />
            <rect x="-32" y="-17" width="11" height="36" rx="4" fill="#FFE08F" stroke="#071B35" strokeWidth="2.5" />
            <rect x="21" y="-17" width="11" height="36" rx="4" fill="#FFE08F" stroke="#071B35" strokeWidth="2.5" />
          </g>

          {/* Impact Sparks */}
          <path d="M174 114 L162 104 M170 126 L156 126 M266 114 L278 104 M270 126 L284 126" stroke="#B8F34A" strokeWidth="3" strokeLinecap="round" />
        </g>

        {/* Top Floating Franchise Shields */}
        <g transform="translate(110, 44)">
          <rect x="0" y="0" width="32" height="32" rx="9" fill="#EC2028" stroke="#FFFFFF" strokeWidth="2" />
          <text x="16" y="20" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="900" fontFamily="sans-serif">RCB</text>
        </g>
        <g transform="translate(204, 24)">
          <rect x="0" y="0" width="32" height="32" rx="9" fill="#F9CD05" stroke="#1D418C" strokeWidth="2" />
          <text x="16" y="20" textAnchor="middle" fill="#0F172A" fontSize="10" fontWeight="900" fontFamily="sans-serif">CSK</text>
        </g>
        <g transform="translate(298, 44)">
          <rect x="0" y="0" width="32" height="32" rx="9" fill="#004B8D" stroke="#FFD141" strokeWidth="2" />
          <text x="16" y="20" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="900" fontFamily="sans-serif">MI</text>
        </g>
      </svg>
    </div>
  );
}
