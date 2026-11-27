'use client';

import React, { useEffect } from 'react';
import { X, Gavel, Clock, SkipForward, Wallet, HelpCircle, Tag } from 'lucide-react';
import { useAudio } from '@/context/AudioContext';

interface AuctionHowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AuctionHowToPlayModal({
  isOpen,
  onClose,
}: AuctionHowToPlayModalProps) {
  const { playSound } = useAudio();

  useEffect(() => {
    if (!isOpen) return;
    playSound('modal-open');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSound('button-click');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, playSound]);

  if (!isOpen) return null;

  const tips = [
    {
      icon: <Tag className="w-4 h-4 text-[#FFC94A]" />,
      title: 'What is Base Price?',
      desc: 'The starting price set for a player. The very first bid opens the auction at the player’s base price.',
      color: '#FFC94A',
    },
    {
      icon: <Gavel className="w-4 h-4 text-[#B8F34A]" />,
      title: 'How Does Bidding Work?',
      desc: 'Click PLACE BID to raise the price by the room’s bid increment. The button always shows the exact next bid amount before you click.',
      color: '#B8F34A',
    },
    {
      icon: <Clock className="w-4 h-4 text-[#FF8138]" />,
      title: 'When the Timer Reaches Zero',
      desc: 'Every valid bid resets the countdown. When the clock hits 0s, the leading franchise wins the player (SOLD). If no one bids, the player goes UNSOLD.',
      color: '#FF8138',
    },
    {
      icon: <SkipForward className="w-4 h-4 text-[#35C5E8]" />,
      title: 'What Does Passing Mean?',
      desc: 'Clicking PASS / SKIP opts your franchise out of the current player lot. If all rival teams pass, the leading bidder wins immediately.',
      color: '#35C5E8',
    },
    {
      icon: <Wallet className="w-4 h-4 text-[#B8F34A]" />,
      title: 'How Remaining Purse Works',
      desc: 'Winning a player deducts the hammer price from your franchise’s remaining purse. You cannot bid more than your remaining purse or exceed squad/overseas limits.',
      color: '#B8F34A',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="How to Play Auction Guide"
    >
      <div
        className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md"
        onClick={() => {
          playSound('button-click');
          onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-lg game-card-elevated border-2 border-[#B8F34A]/60 shadow-[0_24px_70px_rgba(0,0,0,0.9)] overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#071B35] border-b border-white/15">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[#B8F34A]" />
            <span className="font-game font-black text-xs uppercase tracking-widest text-[#B8F34A]">
              QUICK AUCTION GUIDE
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white hover:border-[#FF8138] flex items-center justify-center cursor-pointer"
            aria-label="Close guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-2.5 text-left">
          {tips.map((tip) => (
            <div
              key={tip.title}
              className="bg-[#071B35]/85 border border-white/12 rounded-2xl p-3 flex items-start gap-3"
            >
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border mt-0.5"
                style={{
                  backgroundColor: `${tip.color}18`,
                  borderColor: `${tip.color}45`,
                }}
              >
                {tip.icon}
              </div>
              <div>
                <h4 className="font-game font-black text-xs uppercase text-white mb-0.5">
                  {tip.title}
                </h4>
                <p className="text-xs text-white/75 leading-relaxed">
                  {tip.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 bg-[#051225] border-t border-white/15 flex justify-end">
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onClose();
            }}
            className="arcade-btn arcade-btn-green px-5 py-2 text-xs"
          >
            GOT IT
          </button>
        </div>
      </div>
    </div>
  );
}
