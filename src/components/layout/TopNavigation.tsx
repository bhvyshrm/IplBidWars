'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Gavel, Menu, X, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StartPlayingModal } from '@/components/common/StartPlayingModal';

interface TopNavigationProps {
  onStartPlaying?: () => void;
}

export function TopNavigation({ onStartPlaying }: TopNavigationProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showPlayModal, setShowPlayModal] = useState(false);

  const handleStartPlaying = () => {
    if (onStartPlaying) {
      onStartPlaying();
    } else {
      setShowPlayModal(true);
    }
  };

  return (
    <>
      <header className="w-full bg-[#07090E]/90 backdrop-blur-md border-b border-[#1E2838] sticky top-0 z-40 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          {/* Brand Identity / Wordmark */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#F5BD47] via-[#E5A93C] to-[#B87B14] p-0.5 flex items-center justify-center shadow-[0_0_15px_rgba(229,169,60,0.25)] group-hover:shadow-[0_0_20px_rgba(229,169,60,0.4)] transition-all">
              <div className="w-full h-full bg-[#080B10] rounded-[6px] flex items-center justify-center">
                <Gavel className="w-4 h-4 text-[#F5BD47] group-hover:rotate-[-10deg] transition-transform" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-black tracking-tight text-white text-base sm:text-lg group-hover:text-[#F5BD47] transition-colors uppercase">
                  IPL BID WARS
                </span>
              </div>
              <p className="text-[9px] uppercase tracking-widest text-[#E5A93C] font-mono font-bold leading-none hidden sm:block">
                BUILD. BID. DOMINATE.
              </p>
            </div>
          </Link>

          {/* Minimal Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-8">
            <Link
              href="/"
              className="text-xs font-bold tracking-wider uppercase text-slate-300 hover:text-[#F5BD47] transition-colors"
            >
              Home
            </Link>
            <Link
              href="/#how-to-play"
              className="text-xs font-bold tracking-wider uppercase text-slate-300 hover:text-[#F5BD47] transition-colors"
            >
              How to Play
            </Link>
            <Link
              href="/#about"
              className="text-xs font-bold tracking-wider uppercase text-slate-300 hover:text-[#F5BD47] transition-colors"
            >
              About
            </Link>
          </nav>

          {/* Prominent CTA on Desktop */}
          <div className="hidden md:flex items-center gap-3">
            <Button
              size="sm"
              variant="primary"
              onClick={handleStartPlaying}
              leftIcon={<Sparkles className="w-3.5 h-3.5 text-black" />}
            >
              Start Playing
            </Button>
          </div>

          {/* Mobile Hamburger Button */}
          <div className="flex md:hidden items-center gap-2">
            <Button
              size="compact"
              variant="primary"
              onClick={handleStartPlaying}
              className="text-xs px-3"
            >
              Play
            </Button>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#1E2838] bg-[#0A0D14]/98 px-5 py-4 space-y-3 animate-in slide-in-from-top-2 duration-200">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-bold uppercase tracking-wider text-slate-200 hover:text-[#F5BD47] transition-colors"
            >
              Home
            </Link>
            <Link
              href="/#how-to-play"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-bold uppercase tracking-wider text-slate-200 hover:text-[#F5BD47] transition-colors"
            >
              How to Play
            </Link>
            <Link
              href="/#about"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-bold uppercase tracking-wider text-slate-200 hover:text-[#F5BD47] transition-colors"
            >
              About
            </Link>

            <div className="pt-2 border-t border-[#1E2838]">
              <Button
                fullWidth
                size="md"
                variant="primary"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleStartPlaying();
                }}
              >
                Start Playing
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Start Playing Choice Modal */}
      <StartPlayingModal
        isOpen={showPlayModal}
        onClose={() => setShowPlayModal(false)}
      />
    </>
  );
}
