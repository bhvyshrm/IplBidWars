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
        className="fixed inset-0 bg-black/85 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-lg bg-[#141821] border border-[#C7F36B]/40 rounded-3xl p-6 sm:p-8 shadow-[0_20px_60px_rgba(0,0,0,0.9)] z-10 text-left">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-[#929BAA] hover:text-[#F8FAFC] hover:bg-[#1C2330] transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-2">
          <span className="w-2 h-2 rounded-full bg-[#C7F36B] animate-pulse" />
          <span className="text-xs font-mono font-bold tracking-widest uppercase text-[#C7F36B]">
            CHOOSE YOUR ENTRY
          </span>
        </div>

        <h3 className="text-2xl sm:text-3xl font-black uppercase text-[#F8FAFC] tracking-tight mb-2">
          START PLAYING
        </h3>
        <p className="text-xs sm:text-sm text-[#929BAA] mb-6">
          Pick how you want to enter the IPL Bid Wars arena today.
        </p>

        <div className="space-y-3.5">
          {/* Option 1: Create or Join Room */}
          <Link
            href="/rooms"
            onClick={onClose}
            className="group flex items-center justify-between p-4 rounded-2xl bg-[#090B10] border border-[#242D3D] hover:border-[#C7F36B]/60 hover:bg-[#1C2330] transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#C7F36B]/15 border border-[#C7F36B]/30 flex items-center justify-center text-[#C7F36B] group-hover:scale-105 transition-transform">
                <PlusCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#C7F36B] transition-colors">
                  Create Private Room
                </h4>
                <p className="text-xs text-[#929BAA]">
                  Host an auction room with friends and custom purse rules.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#929BAA] group-hover:text-[#C7F36B] group-hover:translate-x-1 transition-all" />
          </Link>

          {/* Option 2: Join Room */}
          <Link
            href="/rooms"
            onClick={onClose}
            className="group flex items-center justify-between p-4 rounded-2xl bg-[#090B10] border border-[#242D3D] hover:border-[#FF9F43]/60 hover:bg-[#1C2330] transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#FF9F43]/15 border border-[#FF9F43]/30 flex items-center justify-center text-[#FF9F43] group-hover:scale-105 transition-transform">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#FF9F43] transition-colors">
                  Join with Room Code
                </h4>
                <p className="text-xs text-[#929BAA]">
                  Enter a room code sent by your auction host.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#929BAA] group-hover:text-[#FF9F43] group-hover:translate-x-1 transition-all" />
          </Link>

          {/* Option 3: Live Demo */}
          <Link
            href="/auction/demo"
            onClick={onClose}
            className="group flex items-center justify-between p-4 rounded-2xl bg-gradient-to-r from-[#182313] to-[#141821] border border-[#C7F36B]/40 hover:border-[#C7F36B] transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#C7F36B]/20 border border-[#C7F36B]/40 flex items-center justify-center text-[#C7F36B] group-hover:scale-105 transition-transform">
                <Gavel className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#C7F36B] transition-colors">
                    Live Auction Interactive Demo
                  </h4>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#C7F36B]/20 text-[#C7F36B] font-bold border border-[#C7F36B]/30">
                    TRY NOW
                  </span>
                </div>
                <p className="text-xs text-[#929BAA]">
                  Experience live bidding, the hammer clock, and franchise bidding wars.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#929BAA] group-hover:text-[#C7F36B] group-hover:translate-x-1 transition-all" />
          </Link>
        </div>
      </div>
    </div>
  );
}
