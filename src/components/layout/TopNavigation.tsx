'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Gavel, Plus, Users, Menu, X, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

interface TopNavigationProps {
  compact?: boolean;
}

export function TopNavigation({ compact = false }: TopNavigationProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { href: '/', label: 'Home' },
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/rooms/create', label: 'Create Room' },
    { href: '/rooms/join', label: 'Join Room' },
    { href: '/lobby/WARS26', label: 'Lobby' },
    {
      href: '/auction/WARS26',
      label: 'Live Auction',
      isLive: true,
    },
    { href: '/squad', label: 'Squad' },
    { href: '/results', label: 'Results' },
  ];

  return (
    <header
      className={cn(
        'w-full bg-[#0A0E15]/95 backdrop-blur-md border-b border-[#1E2838] sticky top-0 z-40 transition-all',
        compact ? 'py-1.5 px-3' : 'py-3 px-4 sm:px-6'
      )}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#CCFF00] to-[#84CC16] p-0.5 flex items-center justify-center shadow-[0_0_15px_rgba(204,255,0,0.3)]">
              <div className="w-full h-full bg-[#080B10] rounded-[6px] flex items-center justify-center">
                <Gavel className="w-4 h-4 text-[#CCFF00]" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-black tracking-tight text-white text-base group-hover:text-[#CCFF00] transition-colors">
                  IPL BID WARS
                </span>
                <span className="text-[10px] uppercase font-mono px-1 py-0.2 rounded bg-slate-800 text-slate-300 font-bold border border-slate-700">
                  v1.0
                </span>
              </div>
              <p className="text-[9px] uppercase tracking-widest text-[#CCFF00] font-mono font-semibold hidden sm:block">
                BUILD. BID. DOMINATE.
              </p>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1 ml-4">
            {navLinks.map((link) => {
              const isActive = pathname === link.href || (link.href !== '/' && pathname?.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all duration-150 flex items-center gap-1.5',
                    isActive
                      ? 'bg-white/10 text-white font-bold'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                  )}
                >
                  <span>{link.label}</span>
                  {link.isLive && (
                    <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-mono font-black bg-[#CCFF00]/20 text-[#CCFF00] border border-[#CCFF00]/40 animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#CCFF00]" />
                      LIVE
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Quick Stats / User / CTAs */}
        <div className="flex items-center gap-3">
          {/* User Franchise Mini Pill */}
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#131924] border border-[#1E2838] text-xs">
            <div className="w-2 h-2 rounded-full bg-[#CCFF00] animate-pulse" />
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-400 leading-none">Franchise</span>
              <span className="font-bold text-slate-200 text-xs leading-tight">Bangalore Titans</span>
            </div>
            <div className="h-4 w-px bg-slate-700 ml-1" />
            <div className="flex flex-col ml-1">
              <span className="text-[10px] text-slate-400 leading-none">Purse</span>
              <span className="font-mono font-bold text-[#CCFF00] text-xs leading-tight">₹85.5 Cr</span>
            </div>
          </div>

          {/* Quick Create Room CTA */}
          <Link href="/rooms/create" className="hidden md:inline-flex">
            <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />}>
              Create Room
            </Button>
          </Link>

          {/* Mobile Menu Toggle Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-xl bg-[#131924] border border-[#1E2838] text-slate-300 hover:text-white"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden mt-3 pt-3 border-t border-[#1E2838] pb-4 animate-in slide-in-from-top-2 duration-150">
          <div className="grid grid-cols-2 gap-2 mb-3">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    'p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border',
                    isActive
                      ? 'bg-[#1E2838] text-white border-[#CCFF00]/50'
                      : 'bg-[#131924] text-slate-300 border-[#1E2838] hover:border-[#2A384E]'
                  )}
                >
                  <span>{link.label}</span>
                  {link.isLive ? (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#CCFF00]/20 text-[#CCFF00] font-bold">
                      LIVE
                    </span>
                  ) : (
                    <ArrowRight className="w-3 h-3 text-slate-500" />
                  )}
                </Link>
              );
            })}
          </div>

          <div className="flex gap-2">
            <Link href="/rooms/create" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
              <Button fullWidth size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />}>
                Create Room
              </Button>
            </Link>
            <Link href="/rooms/join" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
              <Button fullWidth size="sm" variant="secondary" leftIcon={<Users className="w-3.5 h-3.5" />}>
                Join Room
              </Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
