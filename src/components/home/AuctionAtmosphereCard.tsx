'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { Gavel, Clock, Zap } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function AuctionAtmosphereCard() {
  const [currentBid, setCurrentBid] = useState(1650); // in lakhs (16.50 Cr)
  const [leadingTeam, setLeadingTeam] = useState('Bangalore Titans');
  const [timeLeft, setTimeLeft] = useState(7);
  const [recentBidLog, setRecentBidLog] = useState<{ team: string; amount: string; time: string }[]>([
    { team: 'Bangalore Titans', amount: '₹16.50 Cr', time: 'Just now' },
    { team: 'Mumbai Blitz', amount: '₹16.00 Cr', time: '4s ago' },
    { team: 'Chennai Knights', amount: '₹15.50 Cr', time: '9s ago' },
  ]);
  const [bidSuccessPulse, setBidSuccessPulse] = useState(false);

  // Simulated countdown clock tick
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          return 10; // loop simulation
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
    setTimeLeft(12);
    setBidSuccessPulse(true);
    setTimeout(() => setBidSuccessPulse(false), 600);

    setRecentBidLog((prev) => [
      { team: 'Your Franchise', amount: `₹${crAmount} Cr`, time: 'Just now' },
      ...prev.slice(0, 2),
    ]);
  };

  const formattedBid = `₹${(currentBid / 100).toFixed(2)} Cr`;

  return (
    <div className="relative rounded-2xl bg-[#0B0F17] border border-[#E5A93C]/40 p-5 sm:p-7 shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden">
      {/* Background Ambience */}
      <div className="absolute -top-24 -right-24 w-80 h-80 bg-[#E5A93C]/10 rounded-full blur-[90px] pointer-events-none" />

      {/* Header: Simulated Round Status & Hammer Clock */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1E2838] mb-6">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-white">
            SIMULATED PREVIEW • MARQUEE SET 1
          </span>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-500/10 text-[#F5BD47] border border-[#E5A93C]/30 hidden sm:inline-block">
            MOCK DATA
          </span>
        </div>

        {/* Hammer Countdown Clock */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#121824] border border-[#1E2838]">
          <Clock className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-xs font-mono text-slate-300">
            Hammer Clock:
          </span>
          <span
            className={`text-xs font-mono font-black tabular-nums transition-colors ${
              timeLeft <= 3 ? 'text-red-400 animate-pulse' : 'text-[#F5BD47]'
            }`}
          >
            00:0{timeLeft}s
          </span>
        </div>
      </div>

      {/* Card Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Player Profile & Action Visual */}
        <div className="lg:col-span-5 flex flex-col sm:flex-row items-center gap-4">
          <div className="relative w-28 h-36 sm:w-32 sm:h-44 rounded-xl overflow-hidden border border-[#E5A93C]/40 shadow-lg shrink-0 group">
            <Image
              src="/images/player-hero.jpg"
              alt="Star Cricket Player"
              fill
              className="object-cover object-top group-hover:scale-105 transition-transform duration-300"
              sizes="(max-width: 640px) 112px, 128px"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080B10] via-transparent to-transparent" />
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-center">
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/80 text-[#F5BD47] border border-[#E5A93C]/40">
                LOT #01
              </span>
            </div>
          </div>

          <div className="text-center sm:text-left flex-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#161E2C] border border-[#1E2838] text-[10px] font-mono font-bold text-[#F5BD47] uppercase mb-1.5">
              <span>ALL-ROUNDER</span>
              <span className="text-slate-500">•</span>
              <span className="text-slate-300">PACE / CLUTCH</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight truncate">
              V. SAMPSON
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Right-Hand Bat • 145 KPH Fast Seam
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-4 mt-3 pt-3 border-t border-[#1E2838]/80 text-xs text-slate-300">
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-mono">
                  Base Price
                </span>
                <span className="font-mono font-bold text-white">₹2.00 Cr</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-mono">
                  Tier
                </span>
                <span className="font-mono font-bold text-[#F5BD47]">MARQUEE</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center: Current Highest Bid Display */}
        <div className="lg:col-span-4 bg-[#07090E] border border-[#1E2838] rounded-xl p-4 text-center relative overflow-hidden">
          {bidSuccessPulse && (
            <div className="absolute inset-0 bg-[#E5A93C]/10 animate-pulse pointer-events-none" />
          )}
          <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 block mb-1">
            CURRENT HIGHEST BID
          </span>
          <div className="text-3xl sm:text-4xl font-black font-mono tracking-tight text-[#F5BD47] tabular-nums my-1">
            {formattedBid}
          </div>
          <div className="flex items-center justify-center gap-1.5 mt-2 text-xs">
            <span className="text-slate-400">Winning:</span>
            <span className="font-bold text-white flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#E5A93C]" />
              {leadingTeam}
            </span>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#1E2838] flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>Next Min Bid:</span>
            <span className="text-white font-bold">
              ₹{((currentBid + 25) / 100).toFixed(2)} Cr
            </span>
          </div>
        </div>

        {/* Right: Interactive Mock Bidding Controls */}
        <div className="lg:col-span-3 space-y-2.5">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 text-center lg:text-left">
            INTERACTIVE MOCK PADDLE
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleRaiseBid(25)}
              className="py-2 px-2.5 rounded-lg bg-[#141A26] border border-[#1E2838] hover:border-[#E5A93C] text-xs font-mono font-bold text-slate-200 hover:text-white transition-all cursor-pointer active:scale-95"
            >
              + ₹25 LAKHS
            </button>
            <button
              onClick={() => handleRaiseBid(50)}
              className="py-2 px-2.5 rounded-lg bg-[#141A26] border border-[#1E2838] hover:border-[#E5A93C] text-xs font-mono font-bold text-slate-200 hover:text-white transition-all cursor-pointer active:scale-95"
            >
              + ₹50 LAKHS
            </button>
          </div>

          <Button
            size="md"
            variant="primary"
            fullWidth
            onClick={() => handleRaiseBid(50)}
            leftIcon={<Gavel className="w-4 h-4 text-black" />}
            className="text-xs uppercase tracking-wider"
          >
            RAISE BID (+₹50L)
          </Button>

          <p className="text-[10px] text-center text-slate-400 leading-snug">
            Click to test mock bid response & hammer reset.
          </p>
        </div>
      </div>

      {/* Recent Bids Feed Ticker */}
      <div className="mt-6 pt-4 border-t border-[#1E2838] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 shrink-0">
          <Zap className="w-3.5 h-3.5 text-[#F5BD47]" />
          LATEST WAR LOG:
        </span>
        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-3 text-[11px]">
          {recentBidLog.map((log, index) => (
            <div
              key={index}
              className="flex items-center gap-1.5 bg-[#121824] px-2.5 py-1 rounded-md border border-[#1E2838]"
            >
              <span className="font-semibold text-slate-200">{log.team}:</span>
              <span className="font-mono font-bold text-[#F5BD47]">
                {log.amount}
              </span>
              <span className="text-[10px] text-slate-400">({log.time})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
