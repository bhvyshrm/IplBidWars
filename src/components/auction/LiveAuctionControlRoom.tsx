'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  LogOut,
  Activity,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { CartoonHostAvatar } from '@/components/game/CartoonHostAvatar';
import { GameFranchiseBar } from '@/components/auction/GameFranchiseBar';
import { GamePlayerStage } from '@/components/auction/GamePlayerStage';
import { GameBiddingPanel } from '@/components/auction/GameBiddingPanel';
import { GameBottomQueue } from '@/components/auction/GameBottomQueue';
import { GameActivitySidebar } from '@/components/auction/GameActivitySidebar';
import { GameSoldOverlay } from '@/components/auction/GameSoldOverlay';
import { GameUnsoldOverlay } from '@/components/auction/GameUnsoldOverlay';
import { OrientationNotice } from '@/components/common/OrientationNotice';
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

export function LiveAuctionControlRoom({
  initialRoomCode = 'BID2026',
}: LiveAuctionControlRoomProps) {
  // Players State
  const [players] = useState<Player[]>(MOCK_PLAYERS);
  const [activePlayerIndex, setActivePlayerIndex] = useState<number>(0);
  const activePlayer = players[activePlayerIndex] || players[0];

  // Franchise & Room State
  const [franchises, setFranchises] = useState<Franchise[]>(INITIAL_FRANCHISES);
  const [userFranchiseId, setUserFranchiseId] = useState<string>('blr-titans');
  const [roomCode, setRoomCode] = useState<string>(initialRoomCode);

  // Active Bid & Timer State
  const [currentBid, setCurrentBid] = useState<number>(
    activePlayer.currentBid || activePlayer.basePrice
  );
  const [leadingFranchiseId, setLeadingFranchiseId] = useState<string>('mum-strikers');
  const [timerSeconds, setTimerSeconds] = useState<number>(15);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(true);
  const [hammerStage, setHammerStage] = useState<number>(0); // 0 = none, 1 = once, 2 = twice, 3 = sold

  // Overlays & History
  const [events, setEvents] = useState<BidEvent[]>(MOCK_BID_EVENTS);
  const [showSoldOverlay, setShowSoldOverlay] = useState<boolean>(false);
  const [showUnsoldOverlay, setShowUnsoldOverlay] = useState<boolean>(false);
  const [soldRoster, setSoldRoster] = useState<
    { player: Player; price: number; franchise: Franchise }[]
  >([]);

  // Mobile Activity Panel Toggle
  const [showMobileActivity, setShowMobileActivity] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Load user selected franchise and code from sessionStorage if set
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('ipl_bidwars_room');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.selectedFranchiseId) {
          setUserFranchiseId(parsed.selectedFranchiseId);
        }
        if (parsed.code) {
          setRoomCode(parsed.code);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const userFranchise =
    franchises.find((f) => f.id === userFranchiseId) || franchises[0];
  const leadingFranchise = franchises.find((f) => f.id === leadingFranchiseId);

  // Handler: Drop Hammer (SOLD)
  const handleDropHammer = useCallback(() => {
    setIsTimerRunning(false);
    setHammerStage(3);
    setShowSoldOverlay(true);

    const winner = leadingFranchise || userFranchise;
    const now = new Date();
    const timeStr = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}:${String(
      now.getSeconds()
    ).padStart(2, '0')}`;

    setSoldRoster((prev) => [
      { player: activePlayer, price: currentBid, franchise: winner },
      ...prev,
    ]);

    // Deduct purse and increment squad slot
    setFranchises((prev) =>
      prev.map((f) => {
        if (f.id === winner.id) {
          return {
            ...f,
            purse: Number(Math.max(0, f.purse - currentBid).toFixed(2)),
            spent: Number((f.spent + currentBid).toFixed(2)),
            slotsFilled: f.slotsFilled + 1,
            overseasFilled: activePlayer.isOverseas
              ? f.overseasFilled + 1
              : f.overseasFilled,
          };
        }
        return f;
      })
    );

    const soldEvent: BidEvent = {
      id: `sold-${Date.now()}`,
      timestamp: timeStr,
      playerId: activePlayer.id,
      bidderUsername: winner.name,
      franchiseId: winner.id,
      amount: currentBid,
      type: 'SOLD',
      message: `HAMMER DOWN! ${activePlayer.name} SOLD to ${winner.shortName} for ${formatCrores(currentBid)}!`,
    };
    setEvents((prev) => [soldEvent, ...prev]);
  }, [leadingFranchise, userFranchise, activePlayer, currentBid]);

  // 15-second Countdown Timer Hook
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
              handleDropHammer();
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
  }, [isTimerRunning, timerSeconds, currentBid, activePlayer.basePrice, handleDropHammer]);

  // Handler: User Places Bid
  const handlePlaceBid = (newAmount: number) => {
    if (userFranchise.purse < newAmount) return;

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
      bidderUsername: userFranchise.name,
      franchiseId: userFranchise.id,
      amount: newAmount,
      type: 'BID',
      message: `${userFranchise.shortName} raised paddle to ${formatCrores(newAmount)}!`,
    };

    setEvents((prev) => [newEvent, ...prev]);
  };

  // Handler: Simulate Rival Outbid
  const handleSimulateRivalBid = () => {
    const rivalFranchises = franchises.filter((f) => f.id !== leadingFranchiseId);
    const randomRival =
      rivalFranchises[Math.floor(Math.random() * rivalFranchises.length)];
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
      bidderUsername: randomRival.name,
      franchiseId: randomRival.id,
      amount: rivalBidAmount,
      type: 'BID',
      message: `${randomRival.shortName} counter-bid ${formatCrores(rivalBidAmount)}!`,
    };

    setEvents((prev) => [newEvent, ...prev]);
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
      bidderUsername: 'Auctioneer Hugh',
      franchiseId: '',
      amount: 0,
      type: 'UNSOLD',
      message: `UNSOLD: ${activePlayer.name} passed to reserve pool at ${formatCrores(activePlayer.basePrice)}.`,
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
    setCurrentBid(nextPlayer.currentBid || nextPlayer.basePrice);
    setLeadingFranchiseId(userFranchise.id);
    setTimerSeconds(15);
    setIsTimerRunning(true);
    setHammerStage(0);
  };

  // Handler: Select Player from Queue Strip
  const handleSelectPlayerFromQueue = (selectedPlayer: Player) => {
    const idx = players.findIndex((p) => p.id === selectedPlayer.id);
    if (idx !== -1) {
      setActivePlayerIndex(idx);
      setCurrentBid(selectedPlayer.currentBid || selectedPlayer.basePrice);
      setTimerSeconds(15);
      setIsTimerRunning(true);
      setHammerStage(0);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white select-none overflow-x-hidden">
      {/* 1. Full Stadium Environment Background */}
      <StadiumIllustration showCrowd={true} showPitch={true} />

      {/* 2. Top Header Bar: Host Panel + Room Code + Purses */}
      <header className="relative z-30 flex flex-col bg-[#071B35]/90 border-b border-white/15 backdrop-blur-md">
        <div className="px-3 sm:px-6 py-2 flex items-center justify-between gap-3 max-w-7xl mx-auto w-full">
          {/* Top-Left: Host / Auctioneer Panel */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <CartoonHostAvatar size="sm" />
            <div className="truncate">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-game font-black text-xs sm:text-sm text-white uppercase tracking-wide truncate">
                  AUCTIONEER HUGH
                </span>
                <span className="font-game font-bold text-[9px] uppercase px-1.5 py-0.2 rounded bg-[#FFC94A] text-[#071B35]">
                  HOST
                </span>
                <span className="font-numbers font-black text-[10px] text-[#35C5E8] bg-[#35C5E8]/15 border border-[#35C5E8]/30 px-1.5 py-0.2 rounded hidden xs:inline">
                  #{roomCode}
                </span>
              </div>
              <p className="text-[10px] text-[#B8F34A] font-game font-bold uppercase truncate">
                ROUND 1 • MARQUEE PLAYERS
              </p>
            </div>
          </div>

          {/* Top-Right: Sound toggle + Activity toggle on mobile + Exit */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsMuted(!isMuted)}
              className="w-8 h-8 rounded-xl bg-[#071B35] border border-white/20 flex items-center justify-center text-white/70 hover:text-white transition-colors cursor-pointer"
              title={isMuted ? 'Unmute Sound FX' : 'Mute Sound FX'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-white/40" /> : <Volume2 className="w-4 h-4 text-[#B8F34A]" />}
            </button>

            {/* Mobile Activity Toggle */}
            <button
              onClick={() => setShowMobileActivity(!showMobileActivity)}
              className="lg:hidden arcade-btn arcade-btn-dark px-2.5 py-1.5 text-xs flex items-center gap-1"
            >
              <Activity className="w-3.5 h-3.5 text-[#35C5E8]" />
              <span className="hidden xs:inline">ACTIVITY</span>
            </button>

            <Link
              href="/"
              className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5 text-[#FF5D68] border-[#FF5D68]/30 hover:border-[#FF5D68]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">EXIT</span>
            </Link>
          </div>
        </div>

        {/* Top Area: All Franchise Purses Horizontal Scoreboard */}
        <GameFranchiseBar
          franchises={franchises}
          leadingFranchiseId={leadingFranchiseId}
          userFranchiseId={userFranchiseId}
          onSelectFranchise={(id) => setUserFranchiseId(id)}
        />
      </header>

      {/* 3. Main Arena Content Grid: Player Stage (Centre) + Activity Feed (Right) */}
      <main className="relative z-10 flex-1 max-w-7xl mx-auto px-2 sm:px-4 py-3 sm:py-4 w-full flex flex-col justify-between">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-start">
          {/* Main Stage & Bidding Controls (8 or 9 cols on Desktop) */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-3">
            {/* Player Stage (Reference Image Layout) */}
            <GamePlayerStage
              player={activePlayer}
              currentBid={currentBid}
              leadingFranchise={leadingFranchise}
              userFranchise={userFranchise}
              timerSeconds={timerSeconds}
              hammerStage={hammerStage}
            />

            {/* Bidding Controls Console */}
            <GameBiddingPanel
              player={activePlayer}
              currentBid={currentBid}
              userFranchise={userFranchise}
              leadingFranchise={leadingFranchise}
              onPlaceBid={handlePlaceBid}
              onSimulateRivalBid={handleSimulateRivalBid}
              onDropHammer={handleDropHammer}
              onCallUnsold={handleCallUnsold}
              onNextPlayer={handleNextPlayer}
            />
          </div>

          {/* Right Column: Activity Sidebar (Desktop) */}
          <div className="hidden lg:block lg:col-span-4 xl:col-span-3 h-full">
            <GameActivitySidebar
              events={events}
              soldRoster={soldRoster}
              franchises={franchises}
            />
          </div>
        </div>

        {/* Mobile Activity Drawer (when toggled on small screens) */}
        {showMobileActivity && (
          <div className="lg:hidden fixed inset-x-3 bottom-20 z-40 max-h-[60vh] overflow-hidden rounded-2xl shadow-2xl border-2 border-[#35C5E8]">
            <GameActivitySidebar
              events={events}
              soldRoster={soldRoster}
              franchises={franchises}
            />
          </div>
        )}
      </main>

      {/* 4. Bottom Player Queue Strip */}
      <footer className="relative z-20">
        <GameBottomQueue
          players={players}
          activePlayerId={activePlayer.id}
          onSelectPlayer={handleSelectPlayerFromQueue}
        />
      </footer>

      {/* 5. Sold & Unsold Animated Stamps */}
      {showSoldOverlay && leadingFranchise && (
        <GameSoldOverlay
          player={activePlayer}
          soldPrice={currentBid}
          winningFranchise={leadingFranchise}
          onNextPlayer={handleNextPlayer}
        />
      )}

      {showUnsoldOverlay && (
        <GameUnsoldOverlay
          player={activePlayer}
          onNextPlayer={handleNextPlayer}
          onReAuction={() => {
            setShowUnsoldOverlay(false);
            setTimerSeconds(15);
            setIsTimerRunning(true);
            setHammerStage(0);
          }}
        />
      )}

      {/* 6. Mobile Portrait Orientation Notice */}
      <OrientationNotice />
    </div>
  );
}
