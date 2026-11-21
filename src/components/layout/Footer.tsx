import React from 'react';
import Link from 'next/link';
import { Gavel, ShieldAlert } from 'lucide-react';

export function Footer() {
  return (
    <footer className="w-full bg-[#06080D] border-t border-[#1E2838] mt-auto py-10 px-4 sm:px-6 text-slate-400">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-8 border-b border-[#1E2838]">
          {/* Brand & Tagline */}
          <div className="max-w-md">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-7 h-7 rounded-lg bg-[#E5A93C] p-0.5 flex items-center justify-center">
                <div className="w-full h-full bg-[#080B10] rounded-[6px] flex items-center justify-center">
                  <Gavel className="w-3.5 h-3.5 text-[#F5BD47]" />
                </div>
              </div>
              <span className="font-black text-white text-base tracking-tight uppercase">
                IPL BID WARS
              </span>
            </div>
            <p className="text-[10px] text-[#E5A93C] font-mono font-bold tracking-widest uppercase mb-2">
              BUILD. BID. DOMINATE.
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              An independent multiplayer cricket auction simulator where friends compete by picking franchises, bidding for players, managing purse budgets, and constructing championship squads.
            </p>
          </div>

          {/* Minimal Links */}
          <nav className="flex flex-wrap items-center gap-6 sm:gap-8 text-xs font-bold uppercase tracking-wider">
            <Link href="/" className="hover:text-[#F5BD47] transition-colors">
              Home
            </Link>
            <Link href="/#how-to-play" className="hover:text-[#F5BD47] transition-colors">
              How to Play
            </Link>
            <Link href="/#about" className="hover:text-[#F5BD47] transition-colors">
              About
            </Link>
          </nav>
        </div>

        {/* Copyright and Disclaimer */}
        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[11px] text-slate-400">
          <p>© 2026 IPL Bid Wars. All rights reserved.</p>

          <div className="flex items-center gap-2 text-slate-400">
            <ShieldAlert className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
            <span>
              Independent, unofficial fan-made game. Not affiliated with, endorsed by, or associated with the BCCI, IPL, or any official cricket franchise.
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
