'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Coins,
  Activity,
  ListOrdered,
  LogOut,
  Gavel,
  Trophy,
} from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { PlayerSpotlight } from '@/components/auction/PlayerSpotlight';
import { BiddingConsole } from '@/components/auction/BiddingConsole';
import { FranchisePurseBoard } from '@/components/auction/FranchisePurseBoard';
import { ActivityFeed } from '@/components/auction/ActivityFeed';
import { UpcomingQueue } from '@/components/auction/UpcomingQueue';
import { SoldOverlay } from '@/components/auction/SoldOverlay';
import { UnsoldOverlay } from '@/components/auction/UnsoldOverlay';
import { OrientationNotice } from '@/components/common/OrientationNotice';
import { Drawer } from '@/components/ui/Drawer';
import {
  MOCK_PLAYERS,
  INITIAL_FRANCHISES,
  MOCK_BID_EVENTS,
} from '@/lib/mock-data';
import { Franchise, BidEvent, Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';

interface LiveAuctionControlRoomProps {
  initialRoomCode?: string;
}

export function LiveAuctionControlRoom({ initialRoomCode = 'BID2026' }: LiveAuctionControlRoomProps) {
  const router = useRouter();

  // Mock Players State
  const [players] = useState<Player[]>(MOCK_PLAYERS);
  const [activePlayerIndex, setActivePlayerIndex] = useState<number>(0);
  const activePlayer = players[activePlayerIndex] || players[0];

  // Franchise & Room State
  const [franchises, setFranchises] = useState<Franchise[]>(INITIAL_FRANCHISES);
  const [userFranchiseId, setUserFranchiseId] = useState<string>('blr-titans');
  const [roomCode, setRoomCode] = useState<string>(initialRoomCode);

  // Active Bid & Timer State
  const [currentBid, setCurrentBid] = useState<number>(activePlayer.currentBid || activePlayer.basePrice);
  const [leadingFranchiseId, setLeadingFranchiseId] = useState<string>('blr-titans');
  const [timerSeconds, setTimerSeconds] = useState<number>(15);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(true);
  const [hammerStage, setHammerStage] = useState<number>(0); // 0 = none, 1 = once, 2 = twice, 3 = sold

  // Overlays & History
  const [events, setEvents] = useState<BidEvent[]>(MOCK_BID_EVENTS);
  const [showSoldOverlay, setShowSoldOverlay] = useState<boolean>(false);
  const [showUnsoldOverlay, setShowUnsoldOverlay] = useState<boolean>(false);
  const [soldRoster, setSoldRoster] = useState<{ player: Player; price: number; franchise: Franchise }[]>([]);

  // Mobile / Tablet Drawer & Tabs
  const [mobileTab, setMobileTab] = useState<'purses' | 'feed' | 'queue' | 'roster'>('purses');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerContent, setDrawerContent] = useState<'purses' | 'feed' | 'queue' | 'roster'>('purses');
  const [isCompactLandscape, setIsCompactLandscape] = useState(false);

  // Detect mobile landscape dynamically
  useEffect(() => {
    const checkOrientation = () => {
      if (typeof window === 'undefined') return;
      const isLandscape = window.innerWidth > window.innerHeight;
      const isShort = window.innerHeight <= 600;
      setIsCompactLandscape(isLandscape && isShort);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  // Load user selected franchise and code from sessionStorage if set in /rooms
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('ipl_bidwars_room');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.selectedFranchiseId) {
          setUserFranchiseId(parsed.selectedFranchiseId);
          setLeadingFranchiseId(parsed.selectedFranchiseId);
        }
        if (parsed.code) {
          setRoomCode(parsed.code);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const userFranchise = franchises.find((f) => f.id === userFranchiseId) || franchises[0];
  const leadingFranchise = franchises.find((f) => f.id === leadingFranchiseId);

  // Countdown Timer Hook
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isTimerRunning && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => {
          const next = prev - 1;
          if (next === 6) setHammerStage(1); // Going once
          if (next === 3) setHammerStage(2); // Going twice
          if (next === 0) {
            setIsTimerRunning(false);
            if (currentBid > activePlayer.basePrice) {
              setHammerStage(3);
              setShowSoldOverlay(true);
            } else {
              setShowUnsoldOverlay(true);
            }
          }
          return next;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning, timerSeconds, currentBid, activePlayer.basePrice]);

  // Handler: User Places Bid
  const handlePlaceBid = (newAmount: number) => {
    setCurrentBid(newAmount);
    setLeadingFranchiseId(userFranchise.id);
    setTimerSeconds(15);
    setIsTimerRunning(true);
    setHammerStage(0);

    const now = new Date();
    const timeStr = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}:${String(
      now.getSeconds()
    ).padStart(2, '0')}`;

    const newEvent: BidEvent = {
      id: `bid-${Date.now()}`,
      timestamp: timeStr,
      playerId: activePlayer.id,
      bidderUsername: userFranchise.claimedBy || 'You (Manager)',
      franchiseId: userFranchise.id,
      amount: newAmount,
      type: 'BID',
      message: `${userFranchise.name} raised paddle to ${formatCrores(newAmount)}`,
    };

    setEvents((prev) => [newEvent, ...prev]);
  };

  // Handler: Simulate Rival Outbid
  const handleSimulateRivalBid = () => {
    const rivalFranchises = franchises.filter((f) => f.id !== userFranchise.id);
    const randomRival = rivalFranchises[Math.floor(Math.random() * rivalFranchises.length)];
    const rivalBidAmount = Number((currentBid + 0.5).toFixed(2));

    setCurrentBid(rivalBidAmount);
    setLeadingFranchiseId(randomRival.id);
    setTimerSeconds(15);
    setIsTimerRunning(true);
    setHammerStage(0);

    const now = new Date();
    const timeStr = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}:${String(
      now.getSeconds()
    ).padStart(2, '0')}`;

    const newEvent: BidEvent = {
      id: `bid-${Date.now()}`,
      timestamp: timeStr,
      playerId: activePlayer.id,
      bidderUsername: randomRival.claimedBy || randomRival.name,
      franchiseId: randomRival.id,
      amount: rivalBidAmount,
      type: 'BID',
      message: `${randomRival.name} raised paddle to ${formatCrores(rivalBidAmount)}`,
    };

    setEvents((prev) => [newEvent, ...prev]);
  };

  // Handler: Drop Hammer (SOLD)
  const handleDropHammer = () => {
    setIsTimerRunning(false);
    setHammerStage(3);
    setShowSoldOverlay(true);

    const now = new Date();
    const timeStr = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}:${String(
      now.getSeconds()
    ).padStart(2, '0')}`;

    if (leadingFranchise) {
      setSoldRoster((prev) => [
        { player: activePlayer, price: currentBid, franchise: leadingFranchise },
        ...prev,
      ]);

      // Deduct purse and increment slots
      setFranchises((prev) =>
        prev.map((f) => {
          if (f.id === leadingFranchise.id) {
            return {
              ...f,
              purse: Number(Math.max(0, f.purse - currentBid).toFixed(2)),
              spent: Number((f.spent + currentBid).toFixed(2)),
              slotsFilled: f.slotsFilled + 1,
              overseasFilled: activePlayer.isOverseas ? f.overseasFilled + 1 : f.overseasFilled,
            };
          }
          return f;
        })
      );

      const soldEvent: BidEvent = {
        id: `sold-${Date.now()}`,
        timestamp: timeStr,
        playerId: activePlayer.id,
        bidderUsername: leadingFranchise.name,
        franchiseId: leadingFranchise.id,
        amount: currentBid,
        type: 'SOLD',
        message: `HAMMER DROPPED! ${activePlayer.name} acquired by ${leadingFranchise.name} for ${formatCrores(currentBid)}.`,
      };
      setEvents((prev) => [soldEvent, ...prev]);
    }
  };

  // Handler: Call Unsold
  const handleCallUnsold = () => {
    setIsTimerRunning(false);
    setShowUnsoldOverlay(true);

    const now = new Date();
    const timeStr = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}:${String(
      now.getSeconds()
    ).padStart(2, '0')}`;

    const unsoldEvent: BidEvent = {
      id: `unsold-${Date.now()}`,
      timestamp: timeStr,
      playerId: activePlayer.id,
      bidderUsername: 'Auctioneer',
      franchiseId: '',
      amount: 0,
      type: 'UNSOLD',
      message: `UNSOLD: ${activePlayer.name} passes to the reserve pool at ${formatCrores(activePlayer.basePrice)} base price.`,
    };
    setEvents((prev) => [unsoldEvent, ...prev]);
  };

  // Handler: Next Player
  const handleNextPlayer = () => {
    setShowSoldOverlay(false);
    setShowUnsoldOverlay(false);

    const nextIndex = (activePlayerIndex + 1) % players.length;
    setActivePlayerIndex(nextIndex);

    const nextPlayer = players[nextIndex];
    setCurrentBid(nextPlayer.basePrice);
    setLeadingFranchiseId(userFranchise.id);
    setTimerSeconds(15);
    setIsTimerRunning(true);
    setHammerStage(0);
  };

  // Handler: Re-Auction Unsold Player
  const handleReAuction = () => {
    setShowUnsoldOverlay(false);
    setTimerSeconds(15);
    setIsTimerRunning(true);
    setHammerStage(0);
  };

  const openDrawer = (content: 'purses' | 'feed' | 'queue' | 'roster') => {
    setDrawerContent(content);
    setDrawerOpen(true);
  };

  const handleExit = () => {
    router.push('/rooms');
  };

  return (
    <div className="min-h-screen flex flex-col stadium-bg text-[#F8FAFC]">
      {/* Mobile Portrait Orientation Notice */}
      <OrientationNotice />

      {/* 1. MAIN AUCTION BROADCAST HEADER */}
      <header className="w-full bg-[#090B10]/95 backdrop-blur-md border-b border-[#242D3D] px-3 sm:px-6 py-2.5 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          {/* Left: Branding & Room Meta */}
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="flex items-center gap-2 group shrink-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#C7F36B] to-[#7CB305] p-0.5 flex items-center justify-center shadow-[0_0_12px_rgba(199,243,107,0.3)]">
                <div className="w-full h-full bg-[#090B10] rounded-[9px] flex items-center justify-center">
                  <Gavel className="w-3.5 h-3.5 text-[#C7F36B]" />
                </div>
              </div>
              <span className="font-black text-sm sm:text-base text-[#F8FAFC] tracking-tight uppercase hidden md:inline">
                IPL BID WARS
              </span>
            </Link>

            <div className="h-5 w-[1px] bg-[#242D3D] hidden md:block" />

            <div className="truncate">
              <div className="flex items-center gap-2">
                <span className="font-mono font-black text-[#C7F36B] text-xs px-2 py-0.5 rounded bg-[#C7F36B]/10 border border-[#C7F36B]/30">
                  {roomCode}
                </span>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-[#FF5D68]/20 text-[#FF5D68] border border-[#FF5D68]/40 font-black animate-pulse flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF5D68]" />
                  <span>DEMO AUCTION</span>
                </span>
                <span className="text-xs text-[#929BAA] font-bold hidden sm:inline truncate">
                  ROUND 1: MARQUEE ALL-ROUNDERS
                </span>
              </div>
              <p className="text-[10px] text-[#929BAA] font-mono mt-0.5 hidden xs:block">
                Lot #{activePlayerIndex + 1} of {players.length} • Hammer Timer Active • Mock State
              </p>
            </div>
          </div>

          {/* Right: User Franchise Purse & Exit Button */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* User Purse Pill */}
            <div className="flex items-center gap-2 bg-[#141821] border border-[#242D3D] px-3 py-1.5 rounded-xl text-xs">
              <div
                className="w-4 h-4 rounded-full shrink-0"
                style={{ backgroundColor: userFranchise.primaryColor }}
              />
              <div className="flex flex-col text-right">
                <span className="text-[9px] uppercase font-mono text-[#929BAA] leading-none">
                  {userFranchise.shortName} Purse
                </span>
                <span className="font-mono font-black text-[#C7F36B] text-xs leading-tight">
                  {formatCrores(userFranchise.purse)}
                </span>
              </div>
            </div>

            {/* Quick Drawer Buttons for Small Screens & Mobile Landscape */}
            <div className="flex items-center gap-1.5 lg:hidden">
              <button
                onClick={() => openDrawer('purses')}
                className="px-2.5 py-1.5 rounded-xl bg-[#141821] border border-[#242D3D] text-[11px] font-mono text-[#F8FAFC] flex items-center gap-1 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5 text-[#C7F36B]" />
                <span className="hidden xs:inline">Purses</span>
              </button>
              <button
                onClick={() => openDrawer('feed')}
                className="px-2.5 py-1.5 rounded-xl bg-[#141821] border border-[#242D3D] text-[11px] font-mono text-[#F8FAFC] flex items-center gap-1 cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-[#FF9F43]" />
                <span className="hidden xs:inline">Feed</span>
              </button>
              <button
                onClick={() => openDrawer('queue')}
                className="px-2.5 py-1.5 rounded-xl bg-[#141821] border border-[#242D3D] text-[11px] font-mono text-[#F8FAFC] flex items-center gap-1 cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5 text-[#F5C451]" />
                <span className="hidden xs:inline">Queue</span>
              </button>
            </div>

            {/* Exit Button */}
            <button
              onClick={handleExit}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-[#1C2330] border border-[#242D3D] hover:border-[#FF5D68] text-[#929BAA] hover:text-[#FF5D68] text-xs font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Exit Auction and Return to Lobby"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">EXIT</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. MAIN AUCTION CONTROL ROOM BODY */}
      <main className="flex-1 max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 w-full flex flex-col justify-between">
        {/* DESKTOP 3-COLUMN CONTROL ROOM GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: Upcoming Player Deck (3 Cols on Desktop) */}
          <div className="hidden lg:block lg:col-span-3 h-[700px]">
            <UpcomingQueue
              players={players}
              activePlayerId={activePlayer.id}
              onSelectUpcoming={(p) => {
                const idx = players.findIndex((pl) => pl.id === p.id);
                if (idx !== -1) {
                  setActivePlayerIndex(idx);
                  setCurrentBid(p.basePrice);
                  setTimerSeconds(15);
                  setIsTimerRunning(true);
                  setHammerStage(0);
                }
              }}
            />
          </div>

          {/* CENTER STAGE: Player Spotlight Card & Live Bidding Console (6 Cols on Desktop) */}
          <div
            className={
              isCompactLandscape
                ? 'lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3 items-start'
                : 'lg:col-span-6 space-y-4'
            }
          >
            {/* Player Presentation Card */}
            <PlayerSpotlight
              player={activePlayer}
              currentBid={currentBid}
              leadingFranchiseName={leadingFranchise?.name}
              leadingFranchiseColor={leadingFranchise?.primaryColor}
              compactLandscape={isCompactLandscape}
            />

            {/* Bidding Controls Console */}
            <BiddingConsole
              player={activePlayer}
              currentBid={currentBid}
              leadingFranchise={leadingFranchise}
              userFranchise={userFranchise}
              timerSeconds={timerSeconds}
              maxTimerSeconds={15}
              isTimerRunning={isTimerRunning}
              hammerStage={hammerStage}
              onPlaceBid={handlePlaceBid}
              onSimulateRivalBid={handleSimulateRivalBid}
              onDropHammer={handleDropHammer}
              onCallUnsold={handleCallUnsold}
              onNextPlayer={handleNextPlayer}
              onResetAuction={() => {
                setCurrentBid(activePlayer.basePrice);
                setTimerSeconds(15);
                setIsTimerRunning(true);
                setHammerStage(0);
              }}
              compactLandscape={isCompactLandscape}
            />
          </div>

          {/* RIGHT COLUMN: Franchise Purses & Live Activity Feed (3 Cols on Desktop) */}
          <div className="hidden lg:flex lg:col-span-3 flex-col gap-4 h-[700px]">
            <div className="flex-1 min-h-[340px]">
              <FranchisePurseBoard
                franchises={franchises}
                leadingFranchiseId={leadingFranchiseId}
                userFranchiseId={userFranchise.id}
              />
            </div>
            <div className="flex-1 min-h-[340px]">
              <ActivityFeed events={events} franchises={franchises} />
            </div>
          </div>
        </div>

        {/* MOBILE / SMALL SCREEN SECONDARY TAB STRIP */}
        <div className="mt-8 lg:hidden space-y-6">
          <div className="flex items-center gap-2 border-b border-[#242D3D] pb-3 overflow-x-auto">
            <button
              onClick={() => setMobileTab('purses')}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer whitespace-nowrap ${
                mobileTab === 'purses'
                  ? 'bg-[#C7F36B] text-[#090B10]'
                  : 'text-[#929BAA] hover:text-[#F8FAFC]'
              }`}
            >
              Franchise Purses
            </button>
            <button
              onClick={() => setMobileTab('feed')}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer whitespace-nowrap ${
                mobileTab === 'feed'
                  ? 'bg-[#C7F36B] text-[#090B10]'
                  : 'text-[#929BAA] hover:text-[#F8FAFC]'
              }`}
            >
              Live Bid Feed
            </button>
            <button
              onClick={() => setMobileTab('queue')}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer whitespace-nowrap ${
                mobileTab === 'queue'
                  ? 'bg-[#C7F36B] text-[#090B10]'
                  : 'text-[#929BAA] hover:text-[#F8FAFC]'
              }`}
            >
              Upcoming Deck
            </button>
            {soldRoster.length > 0 && (
              <button
                onClick={() => setMobileTab('roster')}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                  mobileTab === 'roster'
                    ? 'bg-[#C7F36B] text-[#090B10]'
                    : 'text-[#929BAA] hover:text-[#F8FAFC]'
                }`}
              >
                <Trophy className="w-3 h-3" />
                <span>Sold Roster ({soldRoster.length})</span>
              </button>
            )}
          </div>

          <div>
            {mobileTab === 'purses' && (
              <FranchisePurseBoard
                franchises={franchises}
                leadingFranchiseId={leadingFranchiseId}
                userFranchiseId={userFranchise.id}
              />
            )}
            {mobileTab === 'feed' && <ActivityFeed events={events} franchises={franchises} />}
            {mobileTab === 'queue' && (
              <UpcomingQueue
                players={players}
                activePlayerId={activePlayer.id}
                onSelectUpcoming={(p) => {
                  const idx = players.findIndex((pl) => pl.id === p.id);
                  if (idx !== -1) {
                    setActivePlayerIndex(idx);
                    setCurrentBid(p.basePrice);
                    setTimerSeconds(15);
                    setIsTimerRunning(true);
                  }
                }}
              />
            )}
            {mobileTab === 'roster' && (
              <div className="bg-[#141821] border border-[#242D3D] rounded-3xl p-4 space-y-2">
                <h3 className="font-bold text-sm text-[#F8FAFC] mb-2">Sold Players Ledger</h3>
                {soldRoster.map((item, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-[#090B10] border border-[#242D3D] flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-[#F8FAFC]">{item.player.name}</span>
                      <span className="text-[10px] text-[#929BAA] block">{item.franchise.name}</span>
                    </div>
                    <span className="font-mono font-black text-[#C7F36B]">{formatCrores(item.price)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* SLIDE-OVER DRAWER FOR COMPACT MOBILE ACCESS */}
      <Drawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={
          drawerContent === 'purses'
            ? 'Franchise Purse Tracker'
            : drawerContent === 'feed'
            ? 'Live Auction Bid Stream'
            : drawerContent === 'queue'
            ? 'Upcoming Players in Deck'
            : 'Sold Players Ledger'
        }
      >
        {drawerContent === 'purses' && (
          <FranchisePurseBoard
            franchises={franchises}
            leadingFranchiseId={leadingFranchiseId}
            userFranchiseId={userFranchise.id}
          />
        )}
        {drawerContent === 'feed' && <ActivityFeed events={events} franchises={franchises} />}
        {drawerContent === 'queue' && (
          <UpcomingQueue
            players={players}
            activePlayerId={activePlayer.id}
            onSelectUpcoming={(p) => {
              const idx = players.findIndex((pl) => pl.id === p.id);
              if (idx !== -1) {
                setActivePlayerIndex(idx);
                setCurrentBid(p.basePrice);
                setTimerSeconds(15);
                setIsTimerRunning(true);
                setDrawerOpen(false);
              }
            }}
          />
        )}
        {drawerContent === 'roster' && (
          <div className="space-y-2">
            {soldRoster.length === 0 ? (
              <p className="text-xs text-[#929BAA] italic text-center py-6">No players sold yet.</p>
            ) : (
              soldRoster.map((item, idx) => (
                <div key={idx} className="p-2.5 rounded-xl bg-[#090B10] border border-[#242D3D] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-[#F8FAFC]">{item.player.name}</span>
                    <span className="text-[10px] text-[#929BAA] block">{item.franchise.name}</span>
                  </div>
                  <span className="font-mono font-black text-[#C7F36B]">{formatCrores(item.price)}</span>
                </div>
              ))
            )}
          </div>
        )}
      </Drawer>

      {/* 3. SOLD & UNSOLD STATUS OVERLAYS */}
      {showSoldOverlay && (
        <SoldOverlay
          player={activePlayer}
          soldPrice={currentBid}
          winnerFranchise={leadingFranchise}
          onNext={handleNextPlayer}
          onDismiss={() => setShowSoldOverlay(false)}
        />
      )}

      {showUnsoldOverlay && (
        <UnsoldOverlay
          player={activePlayer}
          onNext={handleNextPlayer}
          onDismiss={() => setShowUnsoldOverlay(false)}
          onReAuction={handleReAuction}
        />
      )}

      {/* 4. FOOTER */}
      <Footer />
    </div>
  );
}
