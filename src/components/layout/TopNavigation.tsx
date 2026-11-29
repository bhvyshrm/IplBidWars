'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Gavel, Menu, X, Sparkles, Swords, Layers } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AudioControlPill } from '@/components/audio/AudioControlPill';

interface TopNavigationProps {
  onStartPlaying?: () => void;
  showDemoBadge?: boolean;
}

export function TopNavigation({ showDemoBadge = true }: TopNavigationProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  return (
    <header className="w-full bg-[#090B10]/95 backdrop-blur-md border-b border-[#242D3D] sticky top-0 z-40 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Brand Identity / Wordmark */}
        <Link href="/" className="flex items-center gap-3 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#C7F36B] via-[#A8E634] to-[#7CB305] p-0.5 flex items-center justify-center shadow-[0_0_18px_rgba(199,243,107,0.3)] group-hover:shadow-[0_0_24px_rgba(199,243,107,0.5)] transition-all">
            <div className="w-full h-full bg-[#090B10] rounded-[9px] flex items-center justify-center">
              <Gavel className="w-4 h-4 text-[#C7F36B] group-hover:rotate-[-12deg] transition-transform" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black tracking-tight text-[#F8FAFC] text-base sm:text-lg group-hover:text-[#C7F36B] transition-colors uppercase">
                IPL BID WARS
              </span>
              {showDemoBadge && (
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30 tracking-wider uppercase hidden sm:inline-block">
                  DEMO
                </span>
              )}
            </div>
            <p className="text-[9px] uppercase tracking-widest text-[#929BAA] font-mono font-bold leading-none hidden sm:block">
              BUILD. BID. DOMINATE.
            </p>
          </div>
        </Link>

        {/* Minimal Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-7">
          <Link
            href="/"
            className={`text-xs font-bold tracking-wider uppercase transition-colors ${
              pathname === '/' ? 'text-[#C7F36B]' : 'text-[#929BAA] hover:text-[#F8FAFC]'
            }`}
          >
            Home
          </Link>
          <Link
            href="/#how-to-play"
            className="text-xs font-bold tracking-wider uppercase text-[#929BAA] hover:text-[#F8FAFC] transition-colors"
          >
            How to Play
          </Link>
          <Link
            href="/#about"
            className="text-xs font-bold tracking-wider uppercase text-[#929BAA] hover:text-[#F8FAFC] transition-colors"
          >
            About
          </Link>
          <Link
            href="/sets"
            className={`text-xs font-bold tracking-wider uppercase transition-colors flex items-center gap-1.5 ${
              pathname?.startsWith('/sets') ? 'text-[#C7F36B]' : 'text-[#929BAA] hover:text-[#F8FAFC]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#35C5E8]" />
            <span>Auction Sets</span>
          </Link>
          <Link
            href="/rooms"
            className={`text-xs font-bold tracking-wider uppercase transition-colors flex items-center gap-1.5 ${
              pathname?.startsWith('/rooms') ? 'text-[#C7F36B]' : 'text-[#929BAA] hover:text-[#F8FAFC]'
            }`}
          >
            <span>Rooms</span>
          </Link>
          <Link
            href="/auction/demo"
            className={`text-xs font-bold tracking-wider uppercase transition-colors flex items-center gap-1.5 ${
              pathname?.startsWith('/auction') ? 'text-[#C7F36B]' : 'text-[#929BAA] hover:text-[#F8FAFC]'
            }`}
          >
            <Swords className="w-3.5 h-3.5 text-[#FF9F43]" />
            <span>Live Auction</span>
          </Link>
        </nav>

        {/* Prominent CTA on Desktop */}
        <div className="hidden md:flex items-center gap-3">
          <AudioControlPill compact />
          <Link href="/rooms">
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Sparkles className="w-3.5 h-3.5 text-[#090B10]" />}
              className="uppercase tracking-wider font-black"
            >
              Start Playing
            </Button>
          </Link>
        </div>

        {/* Mobile Hamburger Button */}
        <div className="flex md:hidden items-center gap-2">
          <AudioControlPill compact />
          <Link href="/rooms">
            <Button
              size="compact"
              variant="primary"
              className="text-xs px-3 font-bold"
            >
              Play
            </Button>
          </Link>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-xl text-[#929BAA] hover:text-[#F8FAFC] hover:bg-[#141821] transition-colors cursor-pointer border border-[#242D3D]"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5 text-[#C7F36B]" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#242D3D] bg-[#090B10]/98 px-5 py-4 space-y-3 animate-in slide-in-from-top-2 duration-200">
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className={`block py-2 text-sm font-bold uppercase tracking-wider transition-colors ${
              pathname === '/' ? 'text-[#C7F36B]' : 'text-[#F8FAFC] hover:text-[#C7F36B]'
            }`}
          >
            Home
          </Link>
          <Link
            href="/#how-to-play"
            onClick={() => setMobileMenuOpen(false)}
            className="block py-2 text-sm font-bold uppercase tracking-wider text-[#929BAA] hover:text-[#F8FAFC] transition-colors"
          >
            How to Play
          </Link>
          <Link
            href="/#about"
            onClick={() => setMobileMenuOpen(false)}
            className="block py-2 text-sm font-bold uppercase tracking-wider text-[#929BAA] hover:text-[#F8FAFC] transition-colors"
          >
            About
          </Link>
          <Link
            href="/sets"
            onClick={() => setMobileMenuOpen(false)}
            className={`block py-2 text-sm font-bold uppercase tracking-wider transition-colors ${
              pathname?.startsWith('/sets') ? 'text-[#C7F36B]' : 'text-[#F8FAFC] hover:text-[#C7F36B]'
            }`}
          >
            Auction Sets
          </Link>
          <Link
            href="/rooms"
            onClick={() => setMobileMenuOpen(false)}
            className={`block py-2 text-sm font-bold uppercase tracking-wider transition-colors ${
              pathname?.startsWith('/rooms') ? 'text-[#C7F36B]' : 'text-[#F8FAFC] hover:text-[#C7F36B]'
            }`}
          >
            Lobby & Rooms
          </Link>
          <Link
            href="/auction/demo"
            onClick={() => setMobileMenuOpen(false)}
            className={`block py-2 text-sm font-bold uppercase tracking-wider transition-colors ${
              pathname?.startsWith('/auction') ? 'text-[#C7F36B]' : 'text-[#F8FAFC] hover:text-[#C7F36B]'
            }`}
          >
            Live Auction Demo
          </Link>

          <div className="pt-2 border-t border-[#242D3D]">
            <Link href="/rooms" onClick={() => setMobileMenuOpen(false)} className="w-full block">
              <Button
                fullWidth
                size="md"
                variant="primary"
                className="uppercase tracking-wider"
              >
                Start Playing
              </Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
