'use client';

import React, { useEffect } from 'react';
import {
  X,
  Gavel,
  Clock,
  SkipForward,
  Wallet,
  HelpCircle,
  Tag,
  Archive,
} from 'lucide-react';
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
      title: 'Three Official Base Prices',
      desc: 'Every player in the 300-player pool has a predefined base price of ₹50 Lakh, ₹1 Crore, or ₹2 Crore. The first valid bid opens at that exact base price.',
      color: '#FFC94A',
    },
    {
      icon: <Gavel className="w-4 h-4 text-[#B8F34A]" />,
      title: 'Mandatory Bid Increment Rules',
      desc: 'Bids increase by +₹10 Lakh while the current bid is below ₹1 Crore (e.g., ₹90 L → ₹1 Cr). Once the current bid reaches ₹1 Crore or above, every raise increases by +₹25 Lakh (e.g., ₹1 Cr → ₹1.25 Cr).',
      color: '#B8F34A',
    },
    {
      icon: <Clock className="w-4 h-4 text-[#FF8138]" />,
      title: 'Winning & Timer Rules',
      desc: 'Each valid bid resets the countdown clock. When the timer reaches 0s, the highest valid bidder wins the player (SOLD). Consecutive self-bidding by the leading franchise is disabled.',
      color: '#FF8138',
    },
    {
      icon: <Wallet className="w-4 h-4 text-[#35C5E8]" />,
      title: 'Purse & Squad Discipline',
      desc: 'Winning a player deducts the final price from your franchise purse. Franchises cannot exceed their available remaining purse, total squad slots, or the 8-player overseas cap.',
      color: '#35C5E8',
    },
    {
      icon: <SkipForward className="w-4 h-4 text-[#35C5E8]" />,
      title: 'Passing a Lot',
      desc: 'Clicking PASS / SKIP opts your franchise out of the current player. If all rival eligible franchises pass, the leading bidder wins immediately.',
      color: '#35C5E8',
    },
    {
      icon: <Archive className="w-4 h-4 text-[#FF5D68]" />,
      title: 'Dynamic Set O (Unsold Players)',
      desc: 'If a player receives no bids, they are marked UNSOLD. Capped main-pool unsold players are logged into Set O with their original Player ID and Set code; uncapped players are excluded from Set O.',
      color: '#FF5D68',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Official Auction Rules and Guide"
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
              OFFICIAL AUCTION RULES & PRICING GUIDE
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
