'use client';

import React, { useEffect } from 'react';
import { X, Wallet, Users, Globe, ShieldCheck } from 'lucide-react';
import type { Player } from '@/lib/types';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { ContextualHint } from '@/components/ui/ContextualHint';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface MyFranchiseDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  franchise: AuctionFranchiseState | undefined;
  isOwnFranchise: boolean;
  playersCatalog: Player[];
  onInspectPlayer?: (player: Player) => void;
}

export function MyFranchiseDrawer({
  isOpen,
  onClose,
  franchise,
  isOwnFranchise,
  playersCatalog,
  onInspectPlayer,
}: MyFranchiseDrawerProps) {
  const { playSound } = useAudio();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSound('button-click');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, playSound]);

  if (!isOpen || !franchise) return null;

  const remainingSlots = Math.max(0, franchise.totalSlots - franchise.slotsFilled);
  const minRequiredRemaining = Math.max(
    0,
    franchise.minSquad - franchise.slotsFilled
  );
  const purchasedList = franchise.purchasedPlayers
    .map((entry) => {
      const player = playersCatalog.find((p) => p.id === entry.playerId);
      return player ? { player, price: entry.price } : null;
    })
    .filter(Boolean) as { player: Player; price: number }[];

  const roleCounts = {
    Batter: purchasedList.filter((i) => i.player.role === 'Batter').length,
    Bowler: purchasedList.filter((i) => i.player.role === 'Bowler').length,
    Spinner: purchasedList.filter((i) => i.player.role === 'Spinner').length,
    'All-Rounder': purchasedList.filter((i) => i.player.role === 'All-Rounder').length,
    Wicketkeeper: purchasedList.filter((i) => i.player.role === 'Wicketkeeper').length,
  };

  return (
    <div className="fixed inset-0 z-[60] pointer-events-none flex justify-start">
      <div
        className="fixed inset-0 bg-black/50 lg:bg-transparent pointer-events-auto lg:pointer-events-none"
        onClick={() => {
          playSound('button-click');
          onClose();
        }}
      />

      <aside
        aria-label={isOwnFranchise ? 'My Franchise' : `${franchise.name} Squad`}
        className="relative z-50 pointer-events-auto w-full max-w-sm h-full bg-[#071B35]/95 backdrop-blur-xl border-r-4 shadow-[20px_0_60px_rgba(0,0,0,0.85)] flex flex-col animate-in slide-in-from-left duration-200"
        style={{ borderColor: franchise.primaryColor }}
      >
        {/* Header */}
        <div
          className="p-4 border-b border-white/15 flex items-center justify-between gap-2 bg-[#051225] relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-1.5"
            style={{
              background: `linear-gradient(90deg, ${franchise.primaryColor}, ${franchise.secondaryColor})`,
            }}
          />
          <div className="flex items-center gap-3 min-w-0 mt-0.5">
            <FranchiseBadge
              shortName={franchise.shortName}
              primaryColor={franchise.primaryColor}
              secondaryColor={franchise.secondaryColor}
              textColor={franchise.textColor}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="font-game font-black text-[10px] uppercase px-1.5 py-0.5 rounded border"
                  style={{
                    backgroundColor: franchise.primaryColor,
                    borderColor: franchise.secondaryColor,
                    color: franchise.textColor,
                  }}
                >
                  {isOwnFranchise ? 'MY FRANCHISE' : 'FRANCHISE VIEW'}
                </span>
                {franchise.managerName && (
                  <span className="text-[10px] text-white/80 font-bold truncate">
                    • {franchise.managerName}
                  </span>
                )}
              </div>
              <h2 className="font-display text-2xl text-white uppercase tracking-wide truncate leading-tight mt-0.5">
                {franchise.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white hover:border-[#FF8138] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Close franchise panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Metrics Grid */}
        <div className="p-4 grid grid-cols-2 gap-2.5 border-b border-white/10">
          <div className="bg-[#101C32] border border-[#B8F34A]/35 rounded-2xl p-3">
            <div className="flex items-center justify-between mb-1">
              <span className="font-game text-[10px] font-bold uppercase text-white/60 flex items-center gap-1">
                <Wallet className="w-3 h-3 text-[#B8F34A]" />
                PURSE LEFT
              </span>
              <ContextualHint
                title="Remaining Purse"
                text="Your available budget to bid on players. Winning a bid deducts the final hammer price from this purse."
                align="left"
              />
            </div>
            <div className="font-numbers font-black text-xl text-[#B8F34A]">
              {formatCrores(franchise.purse)}
            </div>
            <span className="text-[10px] font-numbers text-white/60 block">
              Start: {formatCrores(franchise.initialPurse)} • Spent: {formatCrores(franchise.spent)}
            </span>
          </div>

          <div className="bg-[#101C32] border border-[#35C5E8]/35 rounded-2xl p-3">
            <div className="flex items-center justify-between mb-1">
              <span className="font-game text-[10px] font-bold uppercase text-white/60 flex items-center gap-1">
                <Users className="w-3 h-3 text-[#35C5E8]" />
                SQUAD SLOTS
              </span>
            </div>
            <div className="font-numbers font-black text-xl text-white">
              {franchise.slotsFilled}{' '}
              <span className="text-sm text-white/45">/ {franchise.totalSlots}</span>
            </div>
            <span className="text-[10px] font-game text-[#35C5E8]">
              {remainingSlots} open slots
            </span>
          </div>

          <div className="bg-[#101C32]/80 border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[11px] font-game text-white/65 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#FFC94A]" />
              Overseas
            </span>
            <span className="font-numbers font-black text-xs text-[#FFC94A]">
              {franchise.overseasFilled} / {franchise.maxOverseas}
            </span>
          </div>

          <div className="bg-[#101C32]/80 border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[11px] font-game text-white/65 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#B8F34A]" />
              Min Target
            </span>
            <span className="font-numbers font-black text-xs text-white">
              {minRequiredRemaining === 0
                ? 'Met'
                : `${minRequiredRemaining} needed`}
            </span>
          </div>
        </div>

        {/* Role-wise Squad Composition */}
        <div className="px-4 py-3 border-b border-white/10 bg-[#051225]/60">
          <span className="font-game font-black text-[10px] uppercase tracking-wider text-white/60 block mb-2">
            ROLE-WISE COMPOSITION
          </span>
          <div className="grid grid-cols-5 gap-1.5 text-center">
            {[
              { label: 'BAT', val: roleCounts.Batter, color: 'text-[#B8F34A]' },
              { label: 'PACE', val: roleCounts.Bowler, color: 'text-[#FF8138]' },
              { label: 'SPIN', val: roleCounts.Spinner, color: 'text-[#A855F7]' },
              { label: 'ALL', val: roleCounts['All-Rounder'], color: 'text-[#FFC94A]' },
              { label: 'WK', val: roleCounts.Wicketkeeper, color: 'text-[#35C5E8]' },
            ].map((r) => (
              <div
                key={r.label}
                className="bg-[#101C32] border border-white/10 rounded-xl py-1.5 px-1"
              >
                <span className="text-[9px] font-game font-bold text-white/55 block">
                  {r.label}
                </span>
                <span className={`font-numbers font-black text-sm ${r.color}`}>
                  {r.val}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Purchased Players List */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="font-game font-black text-xs uppercase tracking-wider text-white">
              RECENT PURCHASES ({purchasedList.length})
            </h3>
            <span className="text-[10px] text-white/50 font-game">
              Tap player for profile
            </span>
          </div>

          {purchasedList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#101C32]/50 p-6 text-center">
              <p className="font-game text-xs text-white/65 mb-1">
                No players purchased yet
              </p>
              <p className="text-[11px] text-white/45">
                Players acquired during this auction will appear here with their hammer price.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {purchasedList.map(({ player, price }) => (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onInspectPlayer?.(player)}
                  className="w-full text-left p-2.5 rounded-xl bg-[#101C32] border border-white/15 hover:border-[#35C5E8]/60 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-10 rounded-lg bg-[#071B35] border border-white/15 overflow-hidden flex items-center justify-center shrink-0">
                      <CartoonPlayerArt
                        name={player.name}
                        role={player.role}
                        playerCode={player.playerCode}
                        playerTier={player.playerTier}
                        cappedStatus={player.cappedStatus}
                        avatarConfig={player.avatarConfig}
                        accentColor={player.accentColor}
                        size="sm"
                        isOverseas={player.isOverseas}
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="font-game font-black text-xs text-white block truncate">
                        {player.name}
                      </span>
                      <span className="text-[10px] text-white/55 font-game">
                        {player.playerCode ? `${player.playerCode} • ` : ''}
                        {player.role} • {player.nationality}
                      </span>
                    </div>
                  </div>
                  <span className="font-numbers font-black text-xs text-[#B8F34A] shrink-0">
                    {formatCrores(price)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
