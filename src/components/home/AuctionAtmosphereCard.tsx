'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { Gavel, Clock, Zap, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function AuctionAtmosphereCard() {
  const [currentBid, setCurrentBid] = useState(1650); // in lakhs (16.50 Cr)
  const [leadingTeam, setLeadingTeam] = useState('Bangalore Titans');
  const [timeLeft, setTimeLeft] = useState(9);
  const [recentBidLog, setRecentBidLog] = useState<{ team: string; amount: string; time: string }[]>([
    { team: 'Bangalore Titans', amount: '₹16.50 Cr', time: 'Just now' },
    { team: 'Mumbai Strikers', amount: '₹16.00 Cr', time: '4s ago' },
    { team: 'Kolkata Knights', amount: '₹15.50 Cr', time: '8s ago' },
  ]);
  const [bidSuccessPulse, setBidSuccessPulse] = useState(false);

  // Simulated countdown clock tick
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          return 12; // loop simulation
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleRaiseBid = (incrementLakhs: number) => {
    const newBid = currentBid + incrementLakhs;
    const crAmount = (newBid / 100).toFixed(2);
    setCurrentBid(newBid);
    setLeadingTeam('Your Franchise');
    setTimeLeft(15);
    setBidSuccessPulse(true);
    setTimeout(() => setBidSuccessPulse(false), 600);

    setRecentBidLog((prev) => [
      { team: 'Your Franchise', amount: `₹${crAmount} Cr`, time: 'Just now' },
      ...prev.slice(0, 2),
    ]);
  };

  const formattedBid = `₹${(currentBid / 100).toFixed(2)} Cr`;

  return (
    <div className="relative rounded-2xl bg-[#141821] border border-[#242D3D] hover:border-[#C7F36B]/50 p-5 sm:p-7 shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden transition-all duration-300">
      {/* Background Ambience */}
      <div className="absolute -top-24 -right-24 w-80 h-80 bg-[#C7F36B]/10 rounded-full blur-[90px] pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-[#FF9F43]/10 rounded-full blur-[90px] pointer-events-none" />

      {/* Header: Simulated Round Status & Hammer Clock */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#242D3D] mb-6">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF5D68] animate-ping" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#F8FAFC]">
            AUCTION PREVIEW • MARQUEE POOL
          </span>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30 hidden sm:inline-block font-bold">
            INTERACTIVE DEMO
          </span>
        </div>

        {/* Hammer Countdown Clock */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#090B10] border border-[#242D3D]">
          <Clock className="w-3.5 h-3.5 text-[#FF9F43]" />
          <span className="text-xs font-mono text-[#929BAA]">
            Hammer Clock:
          </span>
          <span
            className={`text-xs font-mono font-black tabular-nums transition-colors ${
              timeLeft <= 4 ? 'text-[#FF5D68] animate-pulse' : 'text-[#C7F36B]'
            }`}
          >
            00:{timeLeft < 10 ? `0${timeLeft}` : timeLeft}s
          </span>
        </div>
      </div>

      {/* Card Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Player Profile & Action Visual */}
        <div className="lg:col-span-5 flex flex-col sm:flex-row items-center gap-4">
          <div className="relative w-28 h-36 sm:w-32 sm:h-44 rounded-xl overflow-hidden border border-[#C7F36B]/30 shadow-lg shrink-0 group bg-[#090B10]">
            <Image
              src="/images/player-hero.jpg"
              alt="Star Cricket Player"
              fill
              className="object-cover object-top group-hover:scale-105 transition-transform duration-300"
              sizes="(max-width: 640px) 112px, 128px"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-transparent to-transparent" />
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-center">
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#090B10]/90 text-[#C7F36B] border border-[#C7F36B]/40">
                LOT #01
              </span>
            </div>
          </div>

          <div className="text-center sm:text-left flex-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1C2330] border border-[#242D3D] text-[10px] font-mono font-bold text-[#C7F36B] uppercase mb-1.5">
              <span>ALL-ROUNDER</span>
              <span className="text-[#929BAA]">•</span>
              <span className="text-[#F8FAFC]">FAST SEAM / FINISHER</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black text-[#F8FAFC] uppercase tracking-tight truncate">
              V. SAMPSON
            </h3>
            <p className="text-xs text-[#929BAA] mt-1">
              Right-Hand Aggressive Bat • 145 KPH Fast Seam
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-4 mt-3 pt-3 border-t border-[#242D3D] text-xs text-[#F8FAFC]">
              <div>
                <span className="text-[10px] text-[#929BAA] block uppercase font-mono">
                  Base Price
                </span>
                <span className="font-mono font-bold text-[#F8FAFC]">₹2.00 Cr</span>
              </div>
              <div>
                <span className="text-[10px] text-[#929BAA] block uppercase font-mono">
                  Marquee Tier
                </span>
                <span className="font-mono font-bold text-[#F5C451]">SET 1 ELITE</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center: Current Highest Bid Display */}
        <div className="lg:col-span-4 bg-[#090B10] border border-[#242D3D] rounded-xl p-4 text-center relative overflow-hidden">
          {bidSuccessPulse && (
            <div className="absolute inset-0 bg-[#C7F36B]/15 animate-pulse pointer-events-none" />
          )}
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#929BAA] block mb-1">
            CURRENT HIGHEST BID
          </span>
          <div className="text-3xl sm:text-4xl font-black font-mono tracking-tight text-[#C7F36B] tabular-nums my-1">
            {formattedBid}
          </div>
          <div className="flex items-center justify-center gap-1.5 mt-2 text-xs">
            <span className="text-[#929BAA]">Leading:</span>
            <span className="font-bold text-[#F8FAFC] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#C7F36B]" />
              {leadingTeam}
            </span>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#242D3D] flex items-center justify-between text-[11px] font-mono text-[#929BAA]">
            <span>Next Min Bid:</span>
            <span className="text-[#F8FAFC] font-bold">
              ₹{((currentBid + 25) / 100).toFixed(2)} Cr
            </span>
          </div>
        </div>

        {/* Right: Interactive Mock Bidding Controls */}
        <div className="lg:col-span-3 space-y-2.5">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#929BAA] text-center lg:text-left flex items-center gap-1.5 justify-center lg:justify-start">
            <Sparkles className="w-3 h-3 text-[#C7F36B]" />
            <span>INTERACTIVE TEST PADDLE</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleRaiseBid(25)}
              className="py-2 px-2.5 rounded-xl bg-[#1C2330] border border-[#242D3D] hover:border-[#C7F36B] text-xs font-mono font-bold text-[#F8FAFC] transition-all cursor-pointer active:scale-95"
            >
              + ₹25 LAKHS
            </button>
            <button
              onClick={() => handleRaiseBid(50)}
              className="py-2 px-2.5 rounded-xl bg-[#1C2330] border border-[#242D3D] hover:border-[#C7F36B] text-xs font-mono font-bold text-[#F8FAFC] transition-all cursor-pointer active:scale-95"
            >
              + ₹50 LAKHS
            </button>
          </div>

          <Button
            size="md"
            variant="primary"
            fullWidth
            onClick={() => handleRaiseBid(50)}
            leftIcon={<Gavel className="w-4 h-4 text-[#090B10]" />}
            className="text-xs uppercase tracking-wider font-black"
          >
            RAISE BID (+₹50L)
          </Button>

          <p className="text-[10px] text-center text-[#929BAA] leading-snug">
            Click to test bid reaction and hammer reset.
          </p>
        </div>
      </div>

      {/* Recent Bids Feed Ticker */}
      <div className="mt-6 pt-4 border-t border-[#242D3D] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#929BAA] flex items-center gap-1.5 shrink-0">
          <Zap className="w-3.5 h-3.5 text-[#FF9F43]" />
          LATEST AUCTION BIDS:
        </span>
        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2.5 text-[11px]">
          {recentBidLog.map((log, index) => (
            <div
              key={index}
              className="flex items-center gap-1.5 bg-[#090B10] px-2.5 py-1 rounded-lg border border-[#242D3D]"
            >
              <span className="font-semibold text-[#F8FAFC]">{log.team}:</span>
              <span className="font-mono font-bold text-[#C7F36B]">
                {log.amount}
              </span>
              <span className="text-[10px] text-[#929BAA]">({log.time})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
