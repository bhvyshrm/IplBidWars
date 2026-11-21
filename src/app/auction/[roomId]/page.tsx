'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Coins,
  Activity,
  ListOrdered,
  ArrowLeft,
} from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { PlayerSpotlight } from '@/components/auction/PlayerSpotlight';
import { BiddingConsole } from '@/components/auction/BiddingConsole';
import { FranchisePurseBoard } from '@/components/auction/FranchisePurseBoard';
import { ActivityFeed } from '@/components/auction/ActivityFeed';
import { UpcomingQueue } from '@/components/auction/UpcomingQueue';
import { SoldOverlay } from '@/components/auction/SoldOverlay';
import { UnsoldOverlay } from '@/components/auction/UnsoldOverlay';
import { Drawer } from '@/components/ui/Drawer';
import {
  MOCK_PLAYERS,
  INITIAL_FRANCHISES,
  MOCK_BID_EVENTS,
  DEFAULT_DEMO_ROOM,
} from '@/lib/mock-data';
import { Franchise, BidEvent } from '@/lib/types';
import { formatCrores } from '@/lib/utils';

export default function LiveAuctionPage() {
  const params = useParams();
  const roomId = (params?.roomId as string) || 'WARS26';

  // State
  const players = MOCK_PLAYERS;
  const [activePlayerIndex, setActivePlayerIndex] = useState<number>(0);
  const [franchises, setFranchises] = useState<Franchise[]>(INITIAL_FRANCHISES);
  const [events, setEvents] = useState<BidEvent[]>(MOCK_BID_EVENTS);

  // Active Player and Bidding State
  const activePlayer = players[activePlayerIndex] || players[0];
  const [currentBid, setCurrentBid] = useState<number>(activePlayer.currentBid || activePlayer.basePrice);
  const [leadingFranchiseId, setLeadingFranchiseId] = useState<string>('blr-titans');

  // Timer & Hammer State
  const [timerSeconds, setTimerSeconds] = useState<number>(15);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(true);
  const [hammerStage, setHammerStage] = useState<number>(0); // 0 = none, 1 = once, 2 = twice, 3 = sold

  // Overlays
  const [showSoldOverlay, setShowSoldOverlay] = useState<boolean>(false);
  const [showUnsoldOverlay, setShowUnsoldOverlay] = useState<boolean>(false);

  // Mobile Secondary Navigation Drawer / Tab
  const [mobileTab, setMobileTab] = useState<'console' | 'franchises' | 'feed' | 'queue'>('console');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerContent, setDrawerContent] = useState<'franchises' | 'feed' | 'queue'>('franchises');

  const userFranchise = franchises.find((f) => f.id === 'blr-titans');
  const leadingFranchise = franchises.find((f) => f.id === leadingFranchiseId);

  // Countdown Timer Interval
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isTimerRunning && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => {
          const next = prev - 1;
          // Trigger Hammer stages as clock winds down
          if (next === 6) setHammerStage(1);
          if (next === 3) setHammerStage(2);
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
    setLeadingFranchiseId('blr-titans');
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
      bidderUsername: 'AuctioneerPro',
      franchiseId: 'blr-titans',
      amount: newAmount,
      type: 'BID',
      message: `Bangalore Titans placed bid at ${formatCrores(newAmount)}`,
    };

    setEvents((prev) => [newEvent, ...prev]);
  };

  // Handler: Simulate Rival Outbid
  const handleSimulateRivalBid = () => {
    const rivalFranchises = franchises.filter((f) => f.id !== 'blr-titans');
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
      message: `${randomRival.name} raised bid to ${formatCrores(rivalBidAmount)}`,
    };

    setEvents((prev) => [newEvent, ...prev]);
  };

  // Handler: Drop Hammer Sold
  const handleDropHammer = () => {
    setIsTimerRunning(false);
    setHammerStage(3);
    setShowSoldOverlay(true);

    // Update franchise purse
    if (leadingFranchise) {
      setFranchises((prev) =>
        prev.map((f) => {
          if (f.id === leadingFranchise.id) {
            return {
              ...f,
              purse: Number((f.purse - currentBid).toFixed(2)),
              spent: Number((f.spent + currentBid).toFixed(2)),
              slotsFilled: f.slotsFilled + 1,
              overseasFilled: activePlayer.isOverseas ? f.overseasFilled + 1 : f.overseasFilled,
            };
          }
          return f;
        })
      );
    }
  };

  // Handler: Call Unsold
  const handleCallUnsold = () => {
    setIsTimerRunning(false);
    setShowUnsoldOverlay(true);
  };

  // Handler: Next Player
  const handleNextPlayer = () => {
    setShowSoldOverlay(false);
    setShowUnsoldOverlay(false);

    const nextIndex = (activePlayerIndex + 1) % players.length;
    setActivePlayerIndex(nextIndex);

    const nextPlayer = players[nextIndex];
    setCurrentBid(nextPlayer.basePrice);
    setLeadingFranchiseId('');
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

  const openDrawer = (content: 'franchises' | 'feed' | 'queue') => {
    setDrawerContent(content);
    setDrawerOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col stadium-bg overflow-x-hidden">
      {/* AUCTION BROADCAST TOP NAVIGATION */}
      <header className="w-full bg-[#080B10]/95 backdrop-blur-md border-b border-[#1E2838] px-3 sm:px-6 py-2 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          {/* Left: Back & Room Meta */}
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={`/lobby/${roomId}`}
              className="p-1.5 rounded-lg bg-[#131924] border border-[#1E2838] text-slate-400 hover:text-white transition-colors shrink-0"
              title="Return to lobby"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <div className="truncate">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-[#CCFF00] text-xs">
                  {roomId}
                </span>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.2 rounded bg-red-500/20 text-red-400 border border-red-500/40 font-bold animate-pulse">
                  LIVE
                </span>
                <span className="text-xs text-slate-300 font-bold hidden sm:inline truncate">
                  {DEFAULT_DEMO_ROOM.name}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-mono mt-0.5 hidden xs:block">
                Round 1 • Lot #{activePlayerIndex + 1} of {players.length} • Marquee Pool
              </p>
            </div>
          </div>

          {/* Right: User Quick Purse & Mobile Drawer Triggers */}
          <div className="flex items-center gap-2 shrink-0">
            {/* User Purse Pill */}
            <div className="hidden sm:flex items-center gap-2 bg-[#131924] border border-[#1E2838] px-3 py-1 rounded-xl text-xs">
              <div className="flex flex-col text-right">
                <span className="text-[9px] uppercase font-mono text-slate-400 leading-none">Your Purse</span>
                <span className="font-mono font-bold text-[#CCFF00] text-xs leading-tight">
                  {userFranchise ? formatCrores(userFranchise.purse) : '₹85.5 Cr'}
                </span>
              </div>
            </div>

            {/* Quick Drawer Buttons for Small Screens & Mobile Landscape */}
            <div className="flex items-center gap-1.5 lg:hidden">
              <button
                onClick={() => openDrawer('franchises')}
                className="px-2.5 py-1 rounded-lg bg-[#131924] border border-[#1E2838] text-[11px] font-mono text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5 text-[#CCFF00]" />
                <span className="hidden xs:inline">Purse</span>
              </button>
              <button
                onClick={() => openDrawer('feed')}
                className="px-2.5 py-1 rounded-lg bg-[#131924] border border-[#1E2838] text-[11px] font-mono text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden xs:inline">Feed</span>
              </button>
              <button
                onClick={() => openDrawer('queue')}
                className="px-2.5 py-1 rounded-lg bg-[#131924] border border-[#1E2838] text-[11px] font-mono text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden xs:inline">Queue</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* MAIN AUCTION CONTROL ROOM */}
      <main className="flex-1 max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 w-full flex flex-col justify-between">
        {/* DESKTOP 3-COLUMN / TABLET / RESPONSIVE GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: Upcoming Deck (3 Cols on Desktop) */}
          <div className="hidden lg:block lg:col-span-3 h-[680px]">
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

          {/* CENTER STAGE: Spotlight Player & Live Bidding Console (6 Cols on Desktop) */}
          <div className="lg:col-span-6 space-y-4">
            {/* Player Spotlight Card */}
            <PlayerSpotlight
              player={activePlayer}
              currentBid={currentBid}
              leadingFranchiseName={leadingFranchise?.name}
            />

            {/* Bidding Console */}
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
            />
          </div>

          {/* RIGHT COLUMN: Franchise Purse Tracker & Live Feed (3 Cols on Desktop) */}
          <div className="hidden lg:flex lg:col-span-3 flex-col gap-4 h-[680px]">
            <div className="flex-1 min-h-[330px]">
              <FranchisePurseBoard
                franchises={franchises}
                leadingFranchiseId={leadingFranchiseId}
                userFranchiseId="blr-titans"
              />
            </div>
            <div className="flex-1 min-h-[330px]">
              <ActivityFeed events={events} franchises={franchises} />
            </div>
          </div>
        </div>

        {/* MOBILE PORTRAIT SECONDARY TABS SECTION (Below Main View) */}
        <div className="mt-8 lg:hidden space-y-6">
          <div className="flex items-center gap-2 border-b border-[#1E2838] pb-3">
            <button
              onClick={() => setMobileTab('franchises')}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${
                mobileTab === 'franchises'
                  ? 'bg-[#182313] text-[#CCFF00] border border-[#CCFF00]/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Franchise Purses
            </button>
            <button
              onClick={() => setMobileTab('feed')}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${
                mobileTab === 'feed'
                  ? 'bg-[#182313] text-[#CCFF00] border border-[#CCFF00]/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Live Feed
            </button>
            <button
              onClick={() => setMobileTab('queue')}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${
                mobileTab === 'queue'
                  ? 'bg-[#182313] text-[#CCFF00] border border-[#CCFF00]/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Upcoming Deck
            </button>
          </div>

          <div>
            {mobileTab === 'franchises' && (
              <FranchisePurseBoard
                franchises={franchises}
                leadingFranchiseId={leadingFranchiseId}
                userFranchiseId="blr-titans"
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
          </div>
        </div>
      </main>

      {/* SLIDE-OVER DRAWER FOR LANDSCAPE MOBILE & TABLET COMPACT ACCESS */}
      <Drawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={
          drawerContent === 'franchises'
            ? 'Franchise Purse Tracker'
            : drawerContent === 'feed'
            ? 'Live Auction Bid Stream'
            : 'Upcoming Players in Deck'
        }
      >
        {drawerContent === 'franchises' && (
          <FranchisePurseBoard
            franchises={franchises}
            leadingFranchiseId={leadingFranchiseId}
            userFranchiseId="blr-titans"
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
      </Drawer>

      {/* SOLD & UNSOLD OVERLAYS */}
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

      <Footer />
    </div>
  );
}
