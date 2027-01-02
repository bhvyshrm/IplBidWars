'use client';

import React from 'react';

interface StadiumIllustrationProps {
  showCrowd?: boolean;
  showPitch?: boolean;
  showTowers?: boolean;
  showFloatingDecor?: boolean;
}

export function StadiumIllustration({
  showCrowd = true,
  showPitch = true,
  showTowers = true,
  showFloatingDecor = true,
}: StadiumIllustrationProps) {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0">
      {/* 1. Deep Night Sky Gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#061224] via-[#0A1B36] to-[#07182E]" />

      {/* 2. Sweeping Stadium Floodlight Beams */}
      <div className="absolute -top-10 -left-20 w-[600px] h-[800px] floodlight-cone-left animate-beam-left opacity-60" />
      <div className="absolute -top-10 -right-20 w-[600px] h-[800px] floodlight-cone-right animate-beam-right opacity-60" />

      {/* 3. Floodlight Towers (SVG) */}
      {showTowers && (
        <>
          {/* Left Tower */}
          <div className="absolute top-2 left-4 sm:left-12 opacity-85">
            <svg width="80" height="90" viewBox="0 0 80 90" fill="none">
              {/* Steel truss tower */}
              <path d="M30 90 L38 25 L42 25 L50 90 Z" fill="#1C2F4D" stroke="#35C5E8" strokeWidth="1" />
              <path d="M34 55 L46 55 M36 70 L44 70 M32 40 L48 40" stroke="#35C5E8" strokeWidth="1" opacity="0.6" />
              {/* Floodlight bank */}
              <rect x="20" y="10" width="40" height="18" rx="4" fill="#071B35" stroke="#FFC94A" strokeWidth="2" />
              {/* Glowing bulbs */}
              <circle cx="28" cy="19" r="4" fill="#FFFFFF" className="animate-pulse" />
              <circle cx="40" cy="19" r="4" fill="#FFFFFF" className="animate-pulse" />
              <circle cx="52" cy="19" r="4" fill="#FFFFFF" className="animate-pulse" />
              {/* Outer glow flare */}
              <ellipse cx="40" cy="19" rx="35" ry="16" fill="#35C5E8" opacity="0.25" />
            </svg>
          </div>

          {/* Right Tower */}
          <div className="absolute top-2 right-4 sm:right-12 opacity-85">
            <svg width="80" height="90" viewBox="0 0 80 90" fill="none">
              <path d="M30 90 L38 25 L42 25 L50 90 Z" fill="#1C2F4D" stroke="#35C5E8" strokeWidth="1" />
              <path d="M34 55 L46 55 M36 70 L44 70 M32 40 L48 40" stroke="#35C5E8" strokeWidth="1" opacity="0.6" />
              <rect x="20" y="10" width="40" height="18" rx="4" fill="#071B35" stroke="#B8F34A" strokeWidth="2" />
              <circle cx="28" cy="19" r="4" fill="#FFFFFF" className="animate-pulse" />
              <circle cx="40" cy="19" r="4" fill="#FFFFFF" className="animate-pulse" />
              <circle cx="52" cy="19" r="4" fill="#FFFFFF" className="animate-pulse" />
              <ellipse cx="40" cy="19" rx="35" ry="16" fill="#B8F34A" opacity="0.25" />
            </svg>
          </div>
        </>
      )}

      {/* 4. Stadium Tier Stands & Cheering Audience */}
      {showCrowd && (
        <div className="absolute bottom-0 inset-x-0 h-48 sm:h-64 flex flex-col justify-end">
          {/* Upper Tier Stand Arch */}
          <div className="relative w-full h-24 overflow-hidden opacity-50">
            <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="w-full h-full">
              <path
                d="M0 120 Q600 30 1200 120 L1200 120 L0 120 Z"
                fill="#0E223D"
              />
              {/* Audience light dots / mobile flashlights */}
              {Array.from({ length: 40 }).map((_, i) => (
                <circle
                  key={i}
                  cx={(i * 30 + 15) % 1200}
                  cy={55 + ((i * 7) % 35)}
                  r={i % 3 === 0 ? 2 : 1.2}
                  fill={i % 4 === 0 ? '#B8F34A' : i % 3 === 0 ? '#FFC94A' : i % 2 === 0 ? '#35C5E8' : '#FFFFFF'}
                  opacity={0.4 + (i % 5) * 0.12}
                />
              ))}
            </svg>
          </div>

          {/* Lower Tier Stands with Audience Silhouettes & Flags */}
          <div className="relative w-full h-28 sm:h-36 overflow-hidden">
            <svg viewBox="0 0 1440 160" preserveAspectRatio="none" className="w-full h-full">
              <defs>
                <linearGradient id="standGrad" x1="0" y1="0" x2="0" y2="100%">
                  <stop offset="0%" stopColor="#0B1A30" />
                  <stop offset="100%" stopColor="#040D1B" />
                </linearGradient>
              </defs>
              <path d="M0 160 Q720 70 1440 160 Z" fill="url(#standGrad)" />

              {/* Crowd heads silhouettes */}
              {Array.from({ length: 70 }).map((_, i) => {
                const x = i * 20 + 10;
                const y = 90 + Math.sin(i * 0.4) * 20;
                return (
                  <g key={i}>
                    <circle cx={x} cy={y} r="6" fill="#132742" />
                    {/* Waving fan flags every few spectators */}
                    {i % 7 === 0 && (
                      <g transform={`translate(${x + 4}, ${y - 12}) rotate(${Math.sin(i) * 20})`}>
                        <line x1="0" y1="0" x2="0" y2="16" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.6" />
                        <polygon
                          points="0,0 14,3 0,8"
                          fill={i % 14 === 0 ? '#FF8138' : i % 21 === 0 ? '#B8F34A' : '#FFC94A'}
                        />
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Electronic LED Stadium Perimeter Board */}
          <div className="h-6 sm:h-8 w-full bg-[#050D18] border-y-2 border-[#35C5E8]/40 flex items-center justify-around overflow-hidden px-4 shadow-[0_0_20px_rgba(53,197,232,0.3)]">
            <div className="flex items-center gap-12 font-game font-black text-[11px] sm:text-xs tracking-widest text-[#B8F34A] uppercase whitespace-nowrap opacity-90">
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#B8F34A] animate-ping" />
                IPL BID WARS ARENA
              </span>
              <span className="text-[#FF8138]">BUILD YOUR DREAM XI</span>
              <span className="text-[#FFC94A]">HAMMER TIME • LIVE AUCTION</span>
              <span className="text-[#35C5E8]">VIRTUAL PURSE CLASH</span>
              <span className="text-[#B8F34A]">BID BIG • WIN BIG</span>
            </div>
          </div>
        </div>
      )}

      {/* 5. Lush Green Cricket Field Oval at the very bottom */}
      {showPitch && (
        <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 w-[1200px] sm:w-[1600px] h-48 rounded-[100%] bg-gradient-to-t from-[#155A22] via-[#1E7E34] to-[#2BA84A] opacity-25 border-t-4 border-[#B8F34A]/40 blur-xs" />
      )}

      {/* Subtle floating cricket decor: balls and stars */}
      {showFloatingDecor && (
        <>
          <div className="absolute top-1/4 left-10 sm:left-24 animate-float-bob opacity-40">
            <div className="w-7 h-7 rounded-full bg-[#FF8138] border-2 border-white/60 shadow-[0_0_12px_#FF8138] flex items-center justify-center">
              <div className="w-5 h-0.5 bg-white/70 rotate-45" />
            </div>
          </div>
          <div className="absolute top-1/3 right-12 sm:right-28 animate-float-bob opacity-40" style={{ animationDelay: '1.5s' }}>
            <div className="w-8 h-8 rounded-full bg-[#B8F34A] border-2 border-white/60 shadow-[0_0_15px_#B8F34A] flex items-center justify-center">
              <span className="font-game font-black text-[10px] text-[#071B35]">XI</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
