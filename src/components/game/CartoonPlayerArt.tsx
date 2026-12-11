'use client';

import React, { useEffect, useId, useState } from 'react';
import type { PlayerRole } from '@/lib/types';
import {
  generateDeterministicAvatarConfig,
  type CartoonAvatarConfig,
} from '@/lib/avatar-system';

interface CartoonPlayerArtProps {
  name: string;
  role: PlayerRole | string;
  playerCode?: string | null;
  playerTier?: string | null;
  cappedStatus?: string | null;
  avatarConfig?: CartoonAvatarConfig | null;
  profileImageUrl?: string | null;
  accentColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'hero';
  isOverseas?: boolean;
  showJerseyNumber?: boolean;
}

export function CartoonPlayerArt({
  name,
  role,
  playerCode,
  playerTier,
  cappedStatus,
  avatarConfig,
  profileImageUrl,
  accentColor,
  size = 'hero',
  isOverseas = false,
  showJerseyNumber = true,
}: CartoonPlayerArtProps) {
  const reactUid = useId().replace(/:/g, '');
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [profileImageUrl]);
  const config =
    avatarConfig ??
    generateDeterministicAvatarConfig({
      playerCode,
      fullName: name,
      primaryRole: String(role),
      playerTier,
      isOverseas,
      cappedStatus,
    });

  const primaryJersey = accentColor || config.jerseyPrimary;
  const accent = config.jerseyAccent;
  const pose = config.poseRole;
  const isDetailed = size === 'lg' || size === 'hero';

  const sizeClasses = {
    xs: 'w-8 h-9',
    sm: 'w-12 h-14',
    md: 'w-24 h-28',
    lg: 'w-36 h-40',
    hero: 'w-44 h-48 sm:w-52 sm:h-56',
  }[size];

  const jerseyGradId = `jersey-${reactUid}`;
  const glowGradId = `glow-${reactUid}`;
  const shadowId = `shadow-${reactUid}`;

  const renderHair = () => {
    const h = config.hairColor;
    switch (config.hairStyle) {
      case 0: // Classic athletic quiff
        return (
          <path
            d="M62 80 C58 38 78 20 102 20 C124 20 142 38 138 80 C130 55 114 48 100 48 C84 48 70 55 62 80 Z"
            fill={h}
            stroke="#071B35"
            strokeWidth="2.5"
          />
        );
      case 1: // Swept back flow
        return (
          <path
            d="M60 84 C54 44 74 22 104 22 C132 22 146 44 139 84 C132 58 118 46 98 46 C80 46 68 58 60 84 Z"
            fill={h}
            stroke="#071B35"
            strokeWidth="2.5"
          />
        );
      case 2: // Curly textured crop
        return (
          <g fill={h} stroke="#071B35" strokeWidth="2.2">
            <circle cx="72" cy="48" r="14" />
            <circle cx="88" cy="37" r="15" />
            <circle cx="106" cy="36" r="15" />
            <circle cx="123" cy="44" r="14" />
            <circle cx="132" cy="60" r="10" />
            <circle cx="67" cy="62" r="10" />
          </g>
        );
      case 3: // High fade + spiked crown
        return (
          <path
            d="M64 76 L63 52 L75 34 L88 22 L100 30 L112 20 L126 34 L137 52 L136 76 C126 56 114 49 100 49 C86 49 74 56 64 76 Z"
            fill={h}
            stroke="#071B35"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        );
      case 4: // Side part pro cut
        return (
          <path
            d="M62 78 C60 40 78 24 100 24 C122 24 140 40 138 78 C128 56 112 52 94 46 C78 52 68 62 62 78 Z"
            fill={h}
            stroke="#071B35"
            strokeWidth="2.5"
          />
        );
      case 5: // Short buzz cut
        return (
          <path
            d="M64 78 C64 46 78 34 100 34 C122 34 136 46 136 78 C128 58 116 50 100 50 C84 50 72 58 64 78 Z"
            fill={h}
            stroke="#071B35"
            strokeWidth="2.5"
          />
        );
      case 6: // Long dynamic locks
        return (
          <g fill={h} stroke="#071B35" strokeWidth="2.5">
            <path d="M56 110 C52 55 68 22 100 22 C132 22 148 55 144 110 C138 82 132 62 126 52 C115 47 85 47 74 52 C68 62 62 82 56 110 Z" />
          </g>
        );
      case 7: // Modern wavy crop
      default:
        return (
          <path
            d="M61 80 C58 46 74 26 100 24 C126 26 142 46 139 80 C128 58 112 52 100 54 C88 52 72 58 61 80 Z"
            fill={h}
            stroke="#071B35"
            strokeWidth="2.5"
          />
        );
    }
  };

  const renderHeadgear = () => {
    if (config.headgear === 'helmet') {
      return (
        <g>
          {/* Batting / Keeper Helmet Dome */}
          <path
            d="M57 76 C56 32 76 18 100 18 C124 18 144 32 143 76 L136 78 C124 58 112 54 100 54 C88 54 76 58 64 78 Z"
            fill={primaryJersey}
            stroke="#071B35"
            strokeWidth="3"
          />
          {/* Helmet Peak Visor */}
          <path
            d="M62 66 Q100 54 138 66 L135 74 Q100 62 65 74 Z"
            fill={accent}
            stroke="#071B35"
            strokeWidth="2.2"
          />
          {/* Helmet Crest Stripe */}
          <path d="M95 20 L105 20 L103 55 L97 55 Z" fill="#FFFFFF" opacity="0.85" />
          {/* Side Ear Flap */}
          <path
            d="M57 74 L65 74 L65 104 Q57 104 57 94 Z"
            fill={primaryJersey}
            stroke="#071B35"
            strokeWidth="2.2"
          />
        </g>
      );
    }

    if (config.headgear === 'cap') {
      return (
        <g>
          <path
            d="M60 72 C60 36 78 24 100 24 C122 24 140 36 140 72 Z"
            fill={primaryJersey}
            stroke="#071B35"
            strokeWidth="2.8"
          />
          <path
            d="M61 65 Q102 52 145 68 Q120 74 61 70 Z"
            fill={accent}
            stroke="#071B35"
            strokeWidth="2.2"
          />
          <circle cx="100" cy="44" r="6" fill="#FFFFFF" opacity="0.85" />
        </g>
      );
    }

    if (config.headgear === 'headband') {
      return (
        <path
          d="M63 66 Q100 56 137 66 L136 75 Q100 65 64 75 Z"
          fill={accent}
          stroke="#071B35"
          strokeWidth="2.4"
        />
      );
    }

    return null;
  };

  const renderFacialHair = () => {
    switch (config.facialHair) {
      case 'stubble':
        return (
          <path
            d="M71 98 C72 124 83 135 100 135 C117 135 128 124 129 98 C124 114 114 122 100 122 C86 122 76 114 71 98 Z"
            fill="rgba(20, 20, 20, 0.16)"
          />
        );
      case 'short-beard':
        return (
          <path
            d="M70 96 C70 126 82 138 100 138 C118 138 130 126 130 96 C126 108 118 116 100 116 C82 116 74 108 70 96 Z"
            fill={config.hairColor}
            opacity="0.85"
          />
        );
      case 'full-beard':
        return (
          <path
            d="M68 94 C66 130 82 144 100 144 C118 144 134 130 132 94 C126 108 116 114 100 114 C84 114 74 108 68 94 Z"
            fill={config.hairColor}
            stroke="#071B35"
            strokeWidth="2"
          />
        );
      case 'mustache':
        return (
          <path
            d="M84 105 Q92 99 100 104 Q108 99 116 105 Q108 109 100 107 Q92 109 84 105 Z"
            fill={config.hairColor}
          />
        );
      case 'none':
      default:
        return null;
    }
  };

  const renderMouth = () => {
    switch (config.expression) {
      case 'fierce':
        return (
          <g>
            <path
              d="M86 110 Q100 122 114 110 Q100 114 86 110 Z"
              fill="#FFFFFF"
              stroke="#071B35"
              strokeWidth="2.2"
            />
          </g>
        );
      case 'focused':
        return (
          <path
            d="M90 112 Q100 114 110 111"
            stroke="#071B35"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        );
      case 'calm':
        return (
          <path
            d="M89 110 Q100 117 111 109"
            stroke="#071B35"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        );
      case 'confident':
      default:
        return (
          <g>
            <path
              d="M87 108 Q100 121 113 108"
              stroke="#071B35"
              strokeWidth="2.8"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M91 110 Q100 118 109 110 Z" fill="#FFFFFF" opacity="0.92" />
          </g>
        );
    }
  };

  const renderRolePoseEquipment = () => {
    if (pose === 'Batter') {
      return (
        <g>
          {/* Willow Cricket Bat held in dynamic shoulder stance */}
          <g transform="translate(142, 102) rotate(-22)">
            <rect
              x="0"
              y="0"
              width="14"
              height="74"
              rx="4"
              fill="#F3C98B"
              stroke="#071B35"
              strokeWidth="2.5"
            />
            <path d="M7 4 L7 68" stroke="#C8934A" strokeWidth="2" />
            <rect
              x="3"
              y="-18"
              width="8"
              height="20"
              rx="2"
              fill={accent}
              stroke="#071B35"
              strokeWidth="2"
            />
          </g>
          {/* Batting Glove Accent */}
          <rect
            x="130"
            y="162"
            width="20"
            height="18"
            rx="5"
            fill="#FFFFFF"
            stroke="#071B35"
            strokeWidth="2.4"
          />
          <line x1="136" y1="165" x2="136" y2="177" stroke={accent} strokeWidth="2.5" />
          <line x1="143" y1="165" x2="143" y2="177" stroke={accent} strokeWidth="2.5" />
        </g>
      );
    }

    if (pose === 'Bowler') {
      return (
        <g>
          {/* Pace Ball & Speed Arcs */}
          <path
            d="M16 144 Q30 128 48 134"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M12 156 Q24 146 38 148"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
            fill="none"
          />
          <g transform="translate(22, 146)">
            <circle cx="17" cy="17" r="17" fill="#DC2626" stroke="#071B35" strokeWidth="2.6" />
            <path
              d="M4 17 Q17 6 30 17 Q17 28 4 17"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeDasharray="2.5,2"
              fill="none"
            />
            <circle cx="11" cy="11" r="3" fill="#FFFFFF" opacity="0.55" />
          </g>
        </g>
      );
    }

    if (pose === 'Spinner') {
      return (
        <g>
          {/* Spin Ball + Orbital Spin Swirl */}
          <g transform="translate(20, 144)">
            <path
              d="M-2 28 C-8 10 10 -6 28 0"
              stroke="#A855F7"
              strokeWidth="2.8"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M36 8 C42 26 24 40 8 34"
              stroke="#35C5E8"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="17" cy="17" r="15" fill="#DC2626" stroke="#071B35" strokeWidth="2.5" />
            <path
              d="M6 12 Q17 20 28 12"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeDasharray="2,2"
              fill="none"
            />
            <circle cx="12" cy="10" r="2.8" fill="#FFFFFF" opacity="0.6" />
          </g>
        </g>
      );
    }

    if (pose === 'Wicketkeeper') {
      return (
        <g>
          {/* Stumps Silhouette Behind */}
          <g opacity="0.32" stroke="#FFC94A" strokeWidth="3" strokeLinecap="round">
            <line x1="28" y1="74" x2="28" y2="145" />
            <line x1="37" y1="74" x2="37" y2="145" />
            <line x1="46" y1="74" x2="46" y2="145" />
            <line x1="26" y1="74" x2="48" y2="74" />
          </g>
          {/* Wicketkeeping Gloves */}
          <g transform="translate(18, 146)">
            <path
              d="M6 12 C6 2 28 2 28 12 L31 31 C31 37 3 37 3 31 Z"
              fill="#B8F34A"
              stroke="#071B35"
              strokeWidth="2.6"
            />
            <path d="M9 12 L25 12 L22 22 L12 22 Z" fill="#071B35" opacity="0.85" />
            <circle cx="17" cy="17" r="4" fill="#DC2626" />
          </g>
        </g>
      );
    }

    // All-rounder: Versatile bat + lightning/ball emblem
    return (
      <g>
        <g transform="translate(145, 114) rotate(-18)">
          <rect
            x="0"
            y="0"
            width="12"
            height="60"
            rx="3"
            fill="#F3C98B"
            stroke="#071B35"
            strokeWidth="2.2"
          />
          <rect
            x="3"
            y="-14"
            width="6"
            height="15"
            rx="1.5"
            fill={accent}
            stroke="#071B35"
            strokeWidth="1.8"
          />
        </g>
        <g transform="translate(22, 146)">
          <circle cx="16" cy="16" r="15" fill="#FFC94A" stroke="#071B35" strokeWidth="2.5" />
          <path d="M17 5 L10 17 L16 17 L14 27 L23 14 L17 14 Z" fill="#071B35" />
        </g>
      </g>
    );
  };

  if (profileImageUrl && !imageFailed) {
    return (
      <div
        className={`relative ${sizeClasses} flex items-center justify-center select-none overflow-hidden rounded-xl`}
        data-avatar-id={config.avatarId}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={profileImageUrl}
          alt={name}
          onError={() => setImageFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative ${sizeClasses} flex items-center justify-center select-none`}
      data-avatar-id={config.avatarId}
    >
      <svg
        viewBox="0 0 200 225"
        className="w-full h-full drop-shadow-[0_10px_20px_rgba(0,0,0,0.55)]"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`${name} cartoon cricket avatar (${pose})`}
      >
        <defs>
          <linearGradient id={jerseyGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={primaryJersey} />
            <stop offset="100%" stopColor={config.jerseySecondary} />
          </linearGradient>
          <radialGradient id={glowGradId} cx="50%" cy="45%" r="50%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.38" />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
          <filter id={shadowId} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#000000" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* Stadium Spotlight Aura */}
        <circle cx="100" cy="112" r="88" fill={`url(#${glowGradId})`} />

        {/* Dynamic Light Rays (only on larger sizes for crispness & perf) */}
        {isDetailed && (
          <g opacity="0.12">
            <path d="M100 12 L80 105 L120 105 Z" fill="#FFFFFF" />
            <path d="M35 38 L92 105 L105 114 Z" fill={accent} />
            <path d="M165 38 L108 105 L95 114 Z" fill="#FFC94A" />
          </g>
        )}

        {/* Shoulders & Cricket Uniform */}
        <path
          d="M28 218 Q48 152 100 152 Q152 152 172 218 Z"
          fill={`url(#${jerseyGradId})`}
          stroke="#071B35"
          strokeWidth="3.2"
        />

        {/* Jersey Pattern Variants */}
        {config.jerseyStyle === 0 && (
          <>
            <path d="M78 152 L100 186 L122 152 Z" fill={config.jerseySecondary} />
            <path d="M81 152 L100 182 L119 152" stroke={accent} strokeWidth="3.2" fill="none" />
          </>
        )}
        {config.jerseyStyle === 1 && (
          <>
            <path d="M46 184 Q74 166 100 182 Q126 166 154 184" stroke={accent} strokeWidth="4" fill="none" opacity="0.85" />
            <path d="M76 152 L100 176 L124 152 Z" fill="#FFFFFF" opacity="0.18" />
          </>
        )}
        {config.jerseyStyle === 2 && (
          <>
            <path d="M38 206 L82 156 L96 156 L56 212 Z" fill={accent} opacity="0.3" />
            <path d="M162 206 L118 156 L104 156 L144 212 Z" fill={accent} opacity="0.3" />
          </>
        )}
        {config.jerseyStyle === 3 && (
          <>
            <path d="M80 152 L100 180 L120 152" stroke="#FFFFFF" strokeWidth="3.5" fill="none" />
            <rect x="64" y="182" width="72" height="8" rx="4" fill={accent} opacity="0.45" />
          </>
        )}

        {/* Jersey Number */}
        {showJerseyNumber && isDetailed && (
          <text
            x="100"
            y="206"
            textAnchor="middle"
            fill="#FFFFFF"
            opacity="0.85"
            fontSize="16"
            fontWeight="900"
            fontFamily="monospace"
          >
            {config.jerseyNumber}
          </text>
        )}

        {/* Neck */}
        <rect
          x="86"
          y="124"
          width="28"
          height="34"
          rx="7"
          fill={config.skinTone}
          stroke="#071B35"
          strokeWidth="2.8"
        />
        <path
          d="M86 135 Q100 146 114 135 L114 143 Q100 152 86 143 Z"
          fill={config.skinShadow}
          opacity="0.55"
        />

        {/* Ears */}
        <ellipse
          cx="63"
          cy="90"
          rx="7.5"
          ry="11"
          fill={config.skinTone}
          stroke="#071B35"
          strokeWidth="2.6"
        />
        <ellipse
          cx="137"
          cy="90"
          rx="7.5"
          ry="11"
          fill={config.skinTone}
          stroke="#071B35"
          strokeWidth="2.6"
        />

        {/* Head / Face */}
        <path
          d="M65 84 C65 50 76 40 100 40 C124 40 135 50 135 84 C135 120 121 138 100 138 C79 138 65 120 65 84 Z"
          fill={config.skinTone}
          stroke="#071B35"
          strokeWidth="3.4"
          filter={`url(#${shadowId})`}
        />

        {/* Hair (behind helmet/cap if worn) */}
        {renderHair()}

        {/* Facial Hair */}
        {renderFacialHair()}

        {/* Eyebrows */}
        <path
          d={config.expression === 'fierce' ? 'M73 73 L93 78' : 'M74 74 Q84 69 93 74'}
          stroke="#071B35"
          strokeWidth="3.8"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d={config.expression === 'fierce' ? 'M127 73 L107 78' : 'M107 74 Q116 69 126 74'}
          stroke="#071B35"
          strokeWidth="3.8"
          strokeLinecap="round"
          fill="none"
        />

        {/* Expressive Sports Cartoon Eyes */}
        <ellipse cx="84" cy="86" rx="6.2" ry="7.2" fill="#FFFFFF" stroke="#071B35" strokeWidth="2.2" />
        <circle cx="85" cy="86" r="3.6" fill="#0F172A" />
        <circle cx="86.6" cy="84" r="1.4" fill="#FFFFFF" />

        <ellipse cx="116" cy="86" rx="6.2" ry="7.2" fill="#FFFFFF" stroke="#071B35" strokeWidth="2.2" />
        <circle cx="115" cy="86" r="3.6" fill="#0F172A" />
        <circle cx="116.6" cy="84" r="1.4" fill="#FFFFFF" />

        {/* Nose */}
        <path
          d="M100 84 L97 97 L104 97"
          stroke={config.skinShadow}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Cheeks */}
        <ellipse cx="75" cy="98" rx="5" ry="2.8" fill="#FF8138" opacity="0.28" />
        <ellipse cx="125" cy="98" rx="5" ry="2.8" fill="#FF8138" opacity="0.28" />

        {/* Mouth */}
        {renderMouth()}

        {/* Headgear Overlay */}
        {renderHeadgear()}

        {/* Role-specific Pose & Equipment */}
        {renderRolePoseEquipment()}

        {/* Tier / Overseas Crest */}
        {isDetailed && (
          <g transform="translate(148, 30)">
            <rect
              x="0"
              y="0"
              width="36"
              height="18"
              rx="6"
              fill={
                config.tierBadge === 'OS'
                  ? '#FFC94A'
                  : config.tierBadge === 'IND-A'
                  ? '#B8F34A'
                  : '#35C5E8'
              }
              stroke="#071B35"
              strokeWidth="2"
            />
            <text
              x="18"
              y="12.5"
              textAnchor="middle"
              fill="#071B35"
              fontSize="9"
              fontWeight="900"
              fontFamily="sans-serif"
            >
              {config.tierBadge}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
