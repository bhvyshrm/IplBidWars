'use client';

import React, { useEffect } from 'react';
import {
  X,
  Globe,
  Shield,
  TrendingUp,
  Award,
  Clock,
  Gavel,
  Info,
} from 'lucide-react';
import type { Player } from '@/lib/types';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface PlayerProfileModalProps {
  player: Player | null;
  lotStatus?: Player['status'];
  soldPrice?: number;
  soldToFranchise?: AuctionFranchiseState;
  currentBid?: number | null;
  isOpen: boolean;
  onClose: () => void;
}

export function PlayerProfileModal({
  player,
  lotStatus,
  soldPrice,
  soldToFranchise,
  currentBid,
  isOpen,
  onClose,
}: PlayerProfileModalProps) {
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

  if (!isOpen || !player) return null;

  const status = lotStatus || player.status;
  const stats = player.stats ?? null;

  const battingItems = [
    stats?.runs !== undefined
      ? { label: 'Runs', value: String(stats.runs) }
      : null,
    stats?.strikeRate !== undefined
      ? { label: 'Strike Rate', value: String(stats.strikeRate) }
      : null,
    stats?.average !== undefined
      ? { label: 'Batting Avg', value: String(stats.average) }
      : null,
    stats?.hundreds !== undefined
      ? { label: '100s', value: String(stats.hundreds) }
      : null,
    stats?.fifties !== undefined
      ? { label: '50s', value: String(stats.fifties) }
      : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const bowlingItems = [
    stats?.wickets !== undefined
      ? { label: 'Wickets', value: String(stats.wickets) }
      : null,
    stats?.economy !== undefined
      ? { label: 'Economy', value: String(stats.economy) }
      : null,
    stats?.bestFigures !== undefined
      ? { label: 'Best Figures', value: stats.bestFigures }
      : null,
    stats?.average !== undefined && stats?.wickets !== undefined && stats?.runs === undefined
      ? { label: 'Bowling Avg', value: String(stats.average) }
      : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const fieldingItems = [
    stats?.catches !== undefined
      ? { label: 'Catches', value: String(stats.catches) }
      : null,
    stats?.stumpings !== undefined
      ? { label: 'Stumpings', value: String(stats.stumpings) }
      : null,
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={`${player.name} profile`}
    >
      <div
        className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md"
        onClick={() => {
          playSound('button-click');
          onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-2xl game-card-elevated border-2 border-[#35C5E8]/60 shadow-[0_24px_70px_rgba(0,0,0,0.9)] overflow-hidden max-h-[90vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#071B35] border-b border-white/15 shrink-0">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[#35C5E8]" />
            <span className="font-game font-black text-xs uppercase tracking-widest text-[#35C5E8]">
              PLAYER SCOUTING PROFILE
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white hover:border-[#FF8138] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close player profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto space-y-4 text-left">
          {/* Hero Summary Row */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 bg-[#071B35]/90 border border-white/15 rounded-2xl p-4">
            <div
              className="w-28 h-32 rounded-2xl border-2 border-[#35C5E8]/50 flex items-center justify-center shrink-0 overflow-hidden"
              style={{
                background: `linear-gradient(180deg, ${player.accentColor || '#35C5E8'}30 0%, #071B35 100%)`,
              }}
            >
              <CartoonPlayerArt
                name={player.name}
                role={player.role}
                accentColor={player.accentColor}
                size="md"
                isOverseas={player.isOverseas}
              />
            </div>

            <div className="flex-1 min-w-0 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 mb-1.5">
                <span className="font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-[#B8F34A]/20 text-[#B8F34A] border border-[#B8F34A]/40">
                  {player.role}
                </span>
                {player.isOverseas && (
                  <span className="font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-[#35C5E8]/20 text-[#35C5E8] border border-[#35C5E8]/40 inline-flex items-center gap-1">
                    <Globe className="w-3 h-3" />
                    OVERSEAS
                  </span>
                )}
                <span className="font-game font-bold text-[10px] uppercase px-2 py-0.5 rounded-md bg-white/10 text-white/80">
                  {player.marqueeTier}
                </span>
              </div>

              <h2 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide leading-none">
                {player.name}
              </h2>
              <p className="text-xs sm:text-sm text-white/75 font-medium mt-1">
                {player.subRole}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 text-xs">
                <div className="bg-[#101C32] rounded-xl px-2.5 py-1.5 border border-white/10">
                  <span className="text-[10px] text-white/50 block">Country</span>
                  <strong className="text-white">{player.nationality}</strong>
                </div>
                <div className="bg-[#101C32] rounded-xl px-2.5 py-1.5 border border-white/10">
                  <span className="text-[10px] text-white/50 block">Age</span>
                  <strong className="text-white">
                    {player.age ? `${player.age} yrs` : 'N/A'}
                  </strong>
                </div>
                <div className="bg-[#101C32] rounded-xl px-2.5 py-1.5 border border-white/10 col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-white/50 block">Base Price</span>
                  <strong className="font-numbers text-[#FFC94A]">
                    {formatCrores(player.basePrice)}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Styles & Auction Information */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#071B35]/80 border border-white/10 rounded-2xl p-3.5 space-y-2">
              <h3 className="font-game font-black text-xs uppercase tracking-wider text-[#35C5E8] flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                Playing Profile
              </h3>
              <div className="text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Batting Style</span>
                  <span className="text-white font-semibold text-right">
                    {player.battingStyle}
                  </span>
                </div>
                {player.bowlingStyle && (
                  <div className="flex justify-between gap-2">
                    <span className="text-white/55">Bowling Style</span>
                    <span className="text-white font-semibold text-right">
                      {player.bowlingStyle}
                    </span>
                  </div>
                )}
                {player.previousFranchise && (
                  <div className="flex justify-between gap-2">
                    <span className="text-white/55">Previous Team</span>
                    <span className="text-white font-semibold text-right inline-flex items-center gap-1">
                      <Shield className="w-3 h-3 text-[#FF8138]" />
                      {player.previousFranchise}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-[#071B35]/80 border border-white/10 rounded-2xl p-3.5 space-y-2">
              <h3 className="font-game font-black text-xs uppercase tracking-wider text-[#FFC94A] flex items-center gap-1.5">
                <Gavel className="w-3.5 h-3.5" />
                Auction Details
              </h3>
              <div className="text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Lot Status</span>
                  <span
                    className={`font-game font-black uppercase ${
                      status === 'SOLD'
                        ? 'text-[#B8F34A]'
                        : status === 'UNSOLD'
                        ? 'text-[#FF5D68]'
                        : status === 'IN_AUCTION'
                        ? 'text-[#35C5E8]'
                        : 'text-white/80'
                    }`}
                  >
                    {status === 'IN_AUCTION' ? 'ON THE BLOCK' : status}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Base Price</span>
                  <span className="font-numbers font-bold text-white">
                    {formatCrores(player.basePrice)}
                  </span>
                </div>
                {status === 'IN_AUCTION' && (
                  <div className="flex justify-between gap-2">
                    <span className="text-white/55">Current Bid</span>
                    <span className="font-numbers font-bold text-[#B8F34A]">
                      {currentBid ? formatCrores(currentBid) : 'No bids yet'}
                    </span>
                  </div>
                )}
                {status === 'SOLD' && soldToFranchise && soldPrice !== undefined && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                    <div className="flex items-center gap-1.5">
                      <FranchiseBadge
                        shortName={soldToFranchise.shortName}
                        primaryColor={soldToFranchise.primaryColor}
                        secondaryColor={soldToFranchise.secondaryColor}
                        size="xs"
                      />
                      <span className="font-semibold text-white">
                        {soldToFranchise.name}
                      </span>
                    </div>
                    <span className="font-numbers font-black text-[#B8F34A]">
                      {formatCrores(soldPrice)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Career Summary */}
          <div className="bg-[#071B35]/80 border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-game font-black text-xs uppercase tracking-wider text-[#B8F34A] flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                Career Summary & Verified Stats
              </h3>
              <span className="font-numbers text-xs text-white/70">
                {stats?.matches !== undefined ? `${stats.matches} Matches` : 'Stats Pending'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Batting Stats */}
              <div className="bg-[#101C32]/90 border border-white/10 rounded-xl p-3">
                <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/55 block mb-2">
                  BATTING STATISTICS
                </span>
                {battingItems.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2">
                    {battingItems.map((item) => (
                      <div key={item.label} className="text-center bg-[#071B35] rounded-lg p-1.5 border border-white/5">
                        <span className="text-[9px] text-white/50 block">
                          {item.label}
                        </span>
                        <span className="font-numbers font-black text-sm text-white">
                          {item.value}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-white/45 italic">
                    No batting statistics recorded in dataset.
                  </p>
                )}
              </div>

              {/* Bowling Stats */}
              <div className="bg-[#101C32]/90 border border-white/10 rounded-xl p-3">
                <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/55 block mb-2">
                  BOWLING STATISTICS
                </span>
                {bowlingItems.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2">
                    {bowlingItems.map((item) => (
                      <div key={item.label} className="text-center bg-[#071B35] rounded-lg p-1.5 border border-white/5">
                        <span className="text-[9px] text-white/50 block">
                          {item.label}
                        </span>
                        <span className="font-numbers font-black text-sm text-[#35C5E8]">
                          {item.value}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-white/45 italic">
                    No bowling statistics recorded in dataset.
                  </p>
                )}
              </div>
            </div>

            {fieldingItems.length > 0 && (
              <div className="mt-3 bg-[#101C32]/90 border border-white/10 rounded-xl p-3 flex items-center justify-between">
                <span className="font-game font-bold text-[10px] uppercase tracking-wider text-white/55">
                  WICKETKEEPING / FIELDING
                </span>
                <div className="flex items-center gap-4 text-xs">
                  {fieldingItems.map((item) => (
                    <span key={item.label} className="text-white/80">
                      {item.label}:{' '}
                      <strong className="font-numbers text-[#FFC94A]">
                        {item.value}
                      </strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Recent Performance (Honest Empty State) */}
          <div className="bg-[#071B35]/60 border border-dashed border-white/15 rounded-2xl p-3.5 flex items-center gap-3">
            <Clock className="w-4 h-4 text-white/40 shrink-0" />
            <div>
              <h4 className="font-game font-bold text-xs uppercase text-white/75">
                Recent Match Form
              </h4>
              <p className="text-xs text-white/50">
                Match-by-match recent form logs are not included in the current player dataset.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
