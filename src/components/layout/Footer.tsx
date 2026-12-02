import React from 'react';
import Link from 'next/link';
import { Gavel, ShieldAlert } from 'lucide-react';

export function Footer() {
  return (
    <footer className="w-full bg-[#090B10] border-t border-[#242D3D] mt-auto py-10 px-4 sm:px-6 text-[#929BAA]">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-8 border-b border-[#242D3D]">
          {/* Brand & Tagline */}
          <div className="max-w-md">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-7 h-7 rounded-lg bg-[#C7F36B] p-0.5 flex items-center justify-center shadow-[0_0_12px_rgba(199,243,107,0.3)]">
                <div className="w-full h-full bg-[#090B10] rounded-[6px] flex items-center justify-center">
                  <Gavel className="w-3.5 h-3.5 text-[#C7F36B]" />
                </div>
              </div>
              <span className="font-black text-[#F8FAFC] text-base tracking-tight uppercase">
                IPL BID WARS
              </span>
            </div>
            <p className="text-[10px] text-[#C7F36B] font-mono font-bold tracking-widest uppercase mb-2">
              BUILD. BID. DOMINATE.
            </p>
            <p className="text-xs text-[#929BAA] leading-relaxed">
              An independent multiplayer cricket auction game where friends compete by choosing franchises, bidding for superstar players, managing purse budgets, and constructing their championship squad.
            </p>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-wrap items-center gap-6 sm:gap-8 text-xs font-bold uppercase tracking-wider">
            <Link href="/" className="hover:text-[#C7F36B] transition-colors">
              Home
            </Link>
            <Link href="/#how-to-play" className="hover:text-[#C7F36B] transition-colors">
              How to Play
            </Link>
            <Link href="/#about" className="hover:text-[#C7F36B] transition-colors">
              About
            </Link>
            <Link href="/rooms" className="hover:text-[#C7F36B] transition-colors">
              Rooms Lobby
            </Link>
            <Link href="/auction/demo" className="text-[#FF9F43] hover:text-[#C7F36B] transition-colors">
              Demo Auction
            </Link>
            <Link href="/admin/players" className="hover:text-[#C7F36B] transition-colors">
              Player Pool
            </Link>
            <Link href="/admin/ops" className="hover:text-[#C7F36B] transition-colors">
              Ops Monitor
            </Link>
          </nav>
        </div>

        {/* Copyright and Disclaimer */}
        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[11px] text-[#929BAA]">
          <p>© 2026 IPL Bid Wars. All rights reserved.</p>

          <div className="flex items-center gap-2 text-[#929BAA]">
            <ShieldAlert className="w-3.5 h-3.5 text-[#FF9F43] shrink-0" />
            <span>
              Independent, unofficial cricket gaming concept. Not affiliated with, sponsored by, or endorsed by BCCI, IPL, or any official cricket franchises.
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
