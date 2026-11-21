import React from 'react';
import Link from 'next/link';
import { Gavel, ShieldCheck, Code2 } from 'lucide-react';

export function Footer() {
  return (
    <footer className="w-full bg-[#06090D] border-t border-[#1E2838] mt-auto py-10 px-4 sm:px-6 text-slate-400">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Brand info */}
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-lg bg-[#CCFF00] p-0.5 flex items-center justify-center">
                <div className="w-full h-full bg-[#080B10] rounded-[6px] flex items-center justify-center">
                  <Gavel className="w-3.5 h-3.5 text-[#CCFF00]" />
                </div>
              </div>
              <span className="font-extrabold text-white text-base tracking-tight">
                IPL BID WARS
              </span>
            </div>
            <p className="text-xs text-[#CCFF00] font-mono font-bold tracking-widest uppercase mb-3">
              BUILD. BID. DOMINATE.
            </p>
            <p className="text-xs text-slate-400 max-w-md leading-relaxed mb-4">
              An independent, unofficial multiplayer cricket auction simulator. Experience the tactical
              depth, budget management, and adrenaline of real-time franchise bidding wars.
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-[#CCFF00]" />
              <span>Independent Fan Project • Not affiliated with the BCCI or IPL</span>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200 mb-3">
              Game Navigation
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/dashboard" className="hover:text-[#CCFF00] transition-colors">
                  Player Dashboard
                </Link>
              </li>
              <li>
                <Link href="/rooms/create" className="hover:text-[#CCFF00] transition-colors">
                  Create Private Room
                </Link>
              </li>
              <li>
                <Link href="/rooms/join" className="hover:text-[#CCFF00] transition-colors">
                  Join with Room Code
                </Link>
              </li>
              <li>
                <Link href="/auction/WARS26" className="hover:text-[#CCFF00] transition-colors flex items-center gap-1">
                  <span>Live Auction Arena</span>
                  <span className="text-[9px] px-1 bg-[#CCFF00]/20 text-[#CCFF00] rounded font-mono">DEMO</span>
                </Link>
              </li>
              <li>
                <Link href="/squad" className="hover:text-[#CCFF00] transition-colors">
                  Squad Management
                </Link>
              </li>
              <li>
                <Link href="/results" className="hover:text-[#CCFF00] transition-colors">
                  Auction Results
                </Link>
              </li>
            </ul>
          </div>

          {/* Platform Rules */}
          <div>
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200 mb-3">
              Simulator Rules
            </h4>
            <ul className="space-y-2 text-xs">
              <li className="flex items-center justify-between">
                <span>Standard Purse:</span>
                <span className="text-slate-300 font-mono">₹100 - ₹120 Cr</span>
              </li>
              <li className="flex items-center justify-between">
                <span>Squad Limits:</span>
                <span className="text-slate-300 font-mono">18 to 25 Players</span>
              </li>
              <li className="flex items-center justify-between">
                <span>Max Overseas:</span>
                <span className="text-slate-300 font-mono">8 Players</span>
              </li>
              <li className="flex items-center justify-between">
                <span>Standard Timer:</span>
                <span className="text-slate-300 font-mono">15s Countdown</span>
              </li>
              <li className="flex items-center justify-between">
                <span>Auction Formats:</span>
                <span className="text-slate-300 font-mono">Mega & Mini Draft</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom row */}
        <div className="pt-6 border-t border-[#1E2838] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            © {new Date().getFullYear()} IPL Bid Wars. Unofficial community simulator. All player names for simulation purposes only.
          </div>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com/bhvyshrm/IplBidWars"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-slate-400 hover:text-white transition-colors"
            >
              <Code2 className="w-4 h-4" />
              <span>GitHub</span>
            </a>
            <span className="text-slate-700">•</span>
            <span className="flex items-center gap-1">
              Crafted for cricket strategists
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
