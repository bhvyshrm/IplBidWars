'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Bot,
  ChevronDown,
  Gavel,
  HelpCircle,
  Layers,
  Menu,
  Shield,
  Sliders,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAudio } from '@/context/AudioContext';
import {
  GameRulesModal,
  HowToPlayModal,
  SetupRoomModal,
} from '@/components/game/GameModals';
import { FranchiseGuideModal } from '@/components/game/FranchiseGuideModal';
import { ProfileSettingsModal } from '@/components/game/ProfileSettingsModal';

interface TopNavigationProps {
  onStartPlaying?: () => void;
  showDemoBadge?: boolean;
  onOpenHowToPlay?: () => void;
  onOpenRules?: () => void;
  onOpenFranchiseGuide?: () => void;
  onOpenProfile?: () => void;
}

const NAV_LINKS = [
  { href: '/rooms', label: 'Rooms', icon: Users, matchPrefix: '/rooms' },
  { href: '/sets', label: 'Player Sets', icon: Layers, matchPrefix: '/sets' },
  { href: '/squad', label: 'My Squad', icon: Shield, matchPrefix: '/squad' },
  { href: '/results', label: 'Results', icon: Trophy, matchPrefix: '/results' },
] as const;

export function TopNavigation({
  onOpenHowToPlay,
  onOpenRules,
  onOpenFranchiseGuide,
  onOpenProfile,
}: TopNavigationProps) {
  const pathname = usePathname();
  const { settings, toggleMute, setIsSettingsOpen, playSound, unlockAudio } =
    useAudio();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [guidesOpen, setGuidesOpen] = useState(false);
  const guidesRef = useRef<HTMLDivElement>(null);

  // Built-in fallback modals so header buttons work on every route
  const [internalHowToPlay, setInternalHowToPlay] = useState(false);
  const [internalRules, setInternalRules] = useState(false);
  const [internalFranchiseGuide, setInternalFranchiseGuide] = useState(false);
  const [internalProfile, setInternalProfile] = useState(false);
  const [internalSetup, setInternalSetup] = useState(false);

  const isMuted =
    settings.masterMuted || (!settings.musicEnabled && !settings.sfxEnabled);

  useEffect(() => {
    setMobileMenuOpen(false);
    setGuidesOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!guidesOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (guidesRef.current && !guidesRef.current.contains(e.target as Node)) {
        setGuidesOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGuidesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [guidesOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleMuteClick = () => {
    unlockAudio();
    toggleMute();
    if (isMuted) {
      setTimeout(() => playSound('button-click'), 50);
    }
  };

  const handleOpenSoundSettings = () => {
    unlockAudio();
    playSound('modal-open');
    setMobileMenuOpen(false);
    setGuidesOpen(false);
    setIsSettingsOpen(true);
  };

  const triggerHowToPlay = () => {
    unlockAudio();
    playSound('modal-open');
    setGuidesOpen(false);
    setMobileMenuOpen(false);
    if (onOpenHowToPlay) {
      onOpenHowToPlay();
    } else {
      setInternalHowToPlay(true);
    }
  };

  const triggerRules = () => {
    unlockAudio();
    playSound('modal-open');
    setGuidesOpen(false);
    setMobileMenuOpen(false);
    if (onOpenRules) {
      onOpenRules();
    } else {
      setInternalRules(true);
    }
  };

  const triggerFranchiseGuide = () => {
    unlockAudio();
    playSound('modal-open');
    setGuidesOpen(false);
    setMobileMenuOpen(false);
    if (onOpenFranchiseGuide) {
      onOpenFranchiseGuide();
    } else {
      setInternalFranchiseGuide(true);
    }
  };

  const triggerProfile = () => {
    unlockAudio();
    playSound('modal-open');
    setGuidesOpen(false);
    setMobileMenuOpen(false);
    if (onOpenProfile) {
      onOpenProfile();
    } else {
      setInternalProfile(true);
    }
  };

  const guideItems = [
    {
      label: 'How to Play',
      desc: '4-step quick start',
      icon: HelpCircle,
      onClick: triggerHowToPlay,
    },
    {
      label: 'Auction Rules',
      desc: 'Purse, increments & limits',
      icon: BookOpen,
      onClick: triggerRules,
    },
    {
      label: 'Franchise Guide',
      desc: '10 teams & AI styles',
      icon: Shield,
      onClick: triggerFranchiseGuide,
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#061326]/92 backdrop-blur-md border-b border-white/10 pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
          {/* Left: Logo + Badge */}
          <Link
            href="/"
            onClick={() => playSound('button-click')}
            className="flex items-center gap-2 sm:gap-2.5 group shrink-0 min-w-0"
            aria-label="IPL Bid Wars Home"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#C7F36B] p-[2px] flex items-center justify-center shadow-[0_0_16px_rgba(199,243,107,0.28)] group-hover:shadow-[0_0_22px_rgba(199,243,107,0.45)] transition-shadow shrink-0">
              <div className="w-full h-full bg-[#070E1A] rounded-[9px] flex items-center justify-center">
                <Gavel className="w-4 h-4 text-[#C7F36B] group-hover:-rotate-12 transition-transform" />
              </div>
            </div>
            <div className="min-w-0 flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-[22px] sm:text-2xl tracking-tight text-white leading-none uppercase whitespace-nowrap">
                  IPL BID <span className="text-[#C7F36B]">WARS</span>
                </span>
                <span className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#C7F36B]/12 border border-[#C7F36B]/30 font-game font-bold text-[9px] tracking-[0.14em] text-[#C7F36B] uppercase leading-none">
                  ARENA
                </span>
              </div>
              <span className="hidden xl:block text-[9px] font-game font-semibold tracking-[0.2em] text-slate-400 uppercase leading-none mt-0.5">
                BUILD. BID. DOMINATE.
              </span>
            </div>
          </Link>

          {/* Center: High-Utility Desktop Navigation (md+) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-1 lg:gap-1.5"
          >
            {NAV_LINKS.map((item) => {
              const active = pathname?.startsWith(item.matchPrefix);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => playSound('button-click')}
                  className={`h-9 px-2.5 lg:px-3 rounded-xl text-xs font-game font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors border ${
                    active
                      ? 'bg-[#C7F36B]/12 text-[#C7F36B] border-[#C7F36B]/30'
                      : 'text-slate-300 border-transparent hover:text-white hover:bg-white/[0.07] hover:border-white/10'
                  }`}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}

            {/* Guides Dropdown */}
            <div ref={guidesRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  playSound('button-click');
                  setGuidesOpen((prev) => !prev);
                }}
                aria-expanded={guidesOpen}
                aria-haspopup="menu"
                data-testid="nav-guides-trigger"
                className={`h-9 px-2.5 lg:px-3 rounded-xl text-xs font-game font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors border cursor-pointer ${
                  guidesOpen
                    ? 'bg-white/[0.09] text-white border-white/20'
                    : 'text-slate-300 border-transparent hover:text-white hover:bg-white/[0.07] hover:border-white/10'
                }`}
              >
                <span>Guides</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    guidesOpen ? 'rotate-180 text-[#38BDF8]' : 'text-slate-400'
                  }`}
                />
              </button>

              {guidesOpen && (
                <div
                  role="menu"
                  aria-label="Game Guides"
                  className="absolute right-0 mt-2 w-60 rounded-2xl bg-[#0B1A30]/98 backdrop-blur-xl border border-white/15 shadow-[0_18px_48px_rgba(0,0,0,0.65)] p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  {guideItems.map((guide) => {
                    const Icon = guide.icon;
                    return (
                      <button
                        key={guide.label}
                        type="button"
                        role="menuitem"
                        onClick={guide.onClick}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/[0.08] transition-colors cursor-pointer group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-[#0F1E36] border border-[#38BDF8]/30 flex items-center justify-center shrink-0 group-hover:border-[#38BDF8]/60 transition-colors">
                          <Icon className="w-4 h-4 text-[#38BDF8]" />
                        </div>
                        <div className="min-w-0">
                          <span className="block font-game font-bold text-xs text-white leading-tight">
                            {guide.label}
                          </span>
                          <span className="block text-[11px] text-slate-400 leading-tight mt-0.5">
                            {guide.desc}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right: Audio Mute + Sound Settings + Profile + Mobile Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleMuteClick}
              data-testid="nav-audio-mute-btn"
              className="stadium-btn-tier3 w-9 !px-0"
              title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
              aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
              aria-pressed={isMuted}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-[#FF5D68]" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#C7F36B]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenSoundSettings}
              data-testid="nav-sound-settings-btn"
              className="stadium-btn-tier3 hidden sm:inline-flex w-9 !px-0"
              title="Sound Settings"
              aria-label="Sound Settings"
            >
              <Sliders className="w-3.5 h-3.5 text-[#38BDF8]" />
            </button>

            <button
              type="button"
              onClick={triggerProfile}
              data-testid="nav-profile-btn"
              className="stadium-btn-tier3 w-9 !px-0 lg:w-auto lg:!px-3 gap-1.5"
              title="Profile"
              aria-label="Profile"
            >
              <User className="w-3.5 h-3.5 text-slate-200 shrink-0" />
              <span className="hidden lg:inline">Profile</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                setMobileMenuOpen((prev) => !prev);
              }}
              data-testid="nav-mobile-menu-btn"
              className="stadium-btn-tier3 md:hidden w-9 !px-0"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4 text-[#C7F36B]" />
              ) : (
                <Menu className="w-4 h-4 text-slate-200" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer (Sibling of header so backdrop-filter never clips fixed positioning) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation Menu"
          data-testid="mobile-nav-drawer"
        >
          <div
            className="fixed inset-0 bg-[#040B16]/75 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setMobileMenuOpen(false)}
          />

          <aside className="fixed top-0 right-0 bottom-0 z-10 w-[min(310px,86vw)] bg-[#071529] border-l border-white/12 shadow-[0_0_60px_rgba(0,0,0,0.85)] flex flex-col pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] px-4 overflow-y-auto">
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#C7F36B] p-[2px] flex items-center justify-center">
                  <div className="w-full h-full bg-[#070E1A] rounded-[6px] flex items-center justify-center">
                    <Gavel className="w-3.5 h-3.5 text-[#C7F36B]" />
                  </div>
                </div>
                <span className="font-display text-xl uppercase tracking-tight text-white leading-none">
                  IPL BID <span className="text-[#C7F36B]">WARS</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playSound('button-click');
                  setMobileMenuOpen(false);
                }}
                aria-label="Close navigation menu"
                className="stadium-btn-tier3 w-9 !px-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Primary Links */}
            <div className="py-4 space-y-1.5 border-b border-white/10">
              <p className="px-2 pb-1 font-game text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Navigate
              </p>
              {NAV_LINKS.map((item) => {
                const Icon = item.icon;
                const active = pathname?.startsWith(item.matchPrefix);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      playSound('button-click');
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl font-game font-semibold text-sm flex items-center gap-3 transition-colors border ${
                      active
                        ? 'bg-[#C7F36B]/12 text-[#C7F36B] border-[#C7F36B]/30'
                        : 'text-slate-200 border-transparent hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#C7F36B]' : 'text-[#38BDF8]'
                      }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              <Link
                href="/single-player"
                onClick={() => {
                  unlockAudio();
                  playSound('button-click');
                  setMobileMenuOpen(false);
                }}
                className="stadium-btn-tier2 w-full !min-h-[44px] !text-xs mt-2 gap-2"
              >
                <Bot className="w-4 h-4 text-[#38BDF8]" />
                <span>Play vs AI</span>
              </Link>
            </div>

            {/* Guides */}
            <div className="py-4 space-y-1 border-b border-white/10">
              <p className="px-2 pb-1 font-game text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Guides
              </p>
              {guideItems.map((guide) => {
                const Icon = guide.icon;
                return (
                  <button
                    key={guide.label}
                    type="button"
                    onClick={guide.onClick}
                    className="w-full min-h-[44px] px-3 rounded-xl font-game font-semibold text-sm text-slate-200 hover:bg-white/[0.06] hover:text-white flex items-center gap-3 transition-colors cursor-pointer text-left"
                  >
                    <Icon className="w-4 h-4 text-[#38BDF8] shrink-0" />
                    <span>{guide.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Profile & Audio */}
            <div className="pt-4 space-y-1.5 mt-auto">
              <p className="px-2 pb-1 font-game text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Audio &amp; Account
              </p>
              <button
                type="button"
                onClick={triggerProfile}
                className="w-full min-h-[44px] px-3 rounded-xl font-game font-semibold text-sm text-slate-200 hover:bg-white/[0.06] hover:text-white flex items-center gap-3 transition-colors cursor-pointer text-left"
              >
                <User className="w-4 h-4 text-slate-300 shrink-0" />
                <span>Profile</span>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleMuteClick}
                  className="stadium-btn-tier3 !h-10 gap-1.5"
                >
                  {isMuted ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-[#FF5D68]" />
                      <span>Unmute</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-[#C7F36B]" />
                      <span>Mute</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleOpenSoundSettings}
                  className="stadium-btn-tier3 !h-10 gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Sound</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Fallback Modals (only mounted when parent route does not supply handlers) */}
      {!onOpenHowToPlay && internalHowToPlay && (
        <HowToPlayModal
          isOpen={internalHowToPlay}
          onClose={() => setInternalHowToPlay(false)}
          onOpenPlayNow={() => setInternalSetup(true)}
        />
      )}
      {!onOpenRules && internalRules && (
        <GameRulesModal
          isOpen={internalRules}
          onClose={() => setInternalRules(false)}
        />
      )}
      {!onOpenFranchiseGuide && internalFranchiseGuide && (
        <FranchiseGuideModal
          isOpen={internalFranchiseGuide}
          onClose={() => setInternalFranchiseGuide(false)}
        />
      )}
      {!onOpenProfile && internalProfile && (
        <ProfileSettingsModal
          isOpen={internalProfile}
          onClose={() => setInternalProfile(false)}
          onOpenFranchiseGuide={triggerFranchiseGuide}
        />
      )}
      {!onOpenHowToPlay && internalSetup && (
        <SetupRoomModal
          isOpen={internalSetup}
          onClose={() => setInternalSetup(false)}
          initialMode="create"
        />
      )}
    </>
  );
}
