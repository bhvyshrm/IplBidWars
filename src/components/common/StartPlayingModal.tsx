'use client';

import React from 'react';
import Link from 'next/link';
import { X, PlusCircle, Users, Gavel, ArrowRight } from 'lucide-react';

interface StartPlayingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function StartPlayingModal({ isOpen, onClose }: StartPlayingModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-lg bg-[#0C1017] border border-[#E5A93C]/40 rounded-2xl p-6 sm:p-8 shadow-[0_20px_60px_rgba(0,0,0,0.9)] z-10 text-left">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-2">
          <span className="w-2 h-2 rounded-full bg-[#E5A93C] animate-pulse" />
          <span className="text-xs font-mono font-bold tracking-widest uppercase text-[#F5BD47]">
            CHOOSE YOUR ENTRY
          </span>
        </div>

        <h3 className="text-2xl sm:text-3xl font-black uppercase text-white tracking-tight mb-2">
          START PLAYING
        </h3>
        <p className="text-xs sm:text-sm text-slate-300 mb-6">
          Pick how you want to enter the IPL Bid Wars arena today.
        </p>

        <div className="space-y-3.5">
          {/* Option 1: Create Room */}
          <Link
            href="/rooms/create"
            onClick={onClose}
            className="group flex items-center justify-between p-4 rounded-xl bg-[#111722] border border-[#1E2838] hover:border-[#E5A93C]/60 hover:bg-[#161E2C] transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#E5A93C]/10 border border-[#E5A93C]/30 flex items-center justify-center text-[#F5BD47] group-hover:scale-105 transition-transform">
                <PlusCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white group-hover:text-[#F5BD47] transition-colors">
                  Create Private Room
                </h4>
                <p className="text-xs text-slate-400">
                  Host an auction room with friends and custom purse rules.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-[#F5BD47] group-hover:translate-x-1 transition-all" />
          </Link>

          {/* Option 2: Join Room */}
          <Link
            href="/rooms/join"
            onClick={onClose}
            className="group flex items-center justify-between p-4 rounded-xl bg-[#111722] border border-[#1E2838] hover:border-[#E5A93C]/60 hover:bg-[#161E2C] transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 group-hover:scale-105 transition-transform">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white group-hover:text-sky-300 transition-colors">
                  Join with Room Code
                </h4>
                <p className="text-xs text-slate-400">
                  Enter a 6-digit room code sent by your auction host.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-1 transition-all" />
          </Link>

          {/* Option 3: Live Demo */}
          <Link
            href="/auction/WARS26"
            onClick={onClose}
            className="group flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-[#17130B] to-[#111722] border border-[#E5A93C]/30 hover:border-[#E5A93C] transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#E5A93C]/20 border border-[#E5A93C]/40 flex items-center justify-center text-[#F5BD47] group-hover:scale-105 transition-transform">
                <Gavel className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-white group-hover:text-[#F5BD47] transition-colors">
                    Live Auction Interactive Demo
                  </h4>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#E5A93C]/20 text-[#F5BD47] font-bold border border-[#E5A93C]/30">
                    TRY NOW
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Experience live bidding, the hammer clock, and franchise bidding wars.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-[#F5BD47] group-hover:translate-x-1 transition-all" />
          </Link>
        </div>
      </div>
    </div>
  );
}
