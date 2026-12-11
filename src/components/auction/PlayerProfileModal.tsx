'use client';

import React, { useEffect } from 'react';
import {
  X,
  Globe,
  Shield,
  Award,
  Gavel,
  Info,
  Layers,
  BarChart2,
  AlertCircle,
} from 'lucide-react';
import type { Player } from '@/lib/types';
import type {
  AuctionFranchiseState,
  SoloAiInsight,
} from '@/lib/realtime/auction-types';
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
  insight?: SoloAiInsight | null;
  isOpen: boolean;
  onClose: () => void;
}

function statValueOrUnavailable(value: number | undefined | null, suffix = ''): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'Unavailable';
  }
  return `${value}${suffix}`;
}

export function PlayerProfileModal({
  player,
  lotStatus,
  soldPrice,
  soldToFranchise,
  currentBid,
  insight,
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

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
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

      <div className="relative z-10 w-full max-w-2xl game-card-elevated border-2 border-[#35C5E8]/60 shadow-[0_24px_70px_rgba(0,0,0,0.9)] overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-[#071B35] border-b border-white/15 shrink-0">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[#35C5E8]" />
            <span className="font-game font-black text-xs uppercase tracking-widest text-[#35C5E8]">
              PLAYER DETAILS &amp; SCOUTING CARD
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
        <div className="p-3.5 sm:p-5 overflow-y-auto space-y-3.5 text-left">
          {/* Hero Summary Row */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-3.5 bg-[#071B35]/90 border border-white/15 rounded-2xl p-3.5">
            <div
              className="w-28 h-32 sm:w-36 sm:h-40 rounded-2xl border-2 border-[#35C5E8]/50 flex items-center justify-center shrink-0 overflow-hidden"
              style={{
                background: `linear-gradient(180deg, ${player.accentColor || '#35C5E8'}30 0%, #071B35 100%)`,
              }}
            >
              <CartoonPlayerArt
                name={player.name}
                role={player.role}
                playerCode={player.playerCode}
                playerTier={player.playerTier}
                cappedStatus={player.cappedStatus}
                avatarConfig={player.avatarConfig}
                profileImageUrl={player.profileImageUrl}
                accentColor={player.accentColor}
                size="lg"
                isOverseas={player.isOverseas}
              />
            </div>

            <div className="flex-1 min-w-0 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 mb-1.5">
                {player.playerCode && (
                  <span className="font-numbers font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-[#FFC94A]/20 text-[#FFC94A] border border-[#FFC94A]/40">
                    {player.playerCode}
                  </span>
                )}
                {player.setCode && (
                  <span className="font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-white/10 text-white/85 inline-flex items-center gap-1">
                    <Layers className="w-3 h-3 text-[#35C5E8]" />
                    Set {player.setCode}
                    {player.setCategory ? ` — ${player.setCategory}` : ''}
                  </span>
                )}
                <span className="font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-[#B8F34A]/20 text-[#B8F34A] border border-[#B8F34A]/40">
                  {player.role}
                </span>
                {player.isOverseas && (
                  <span className="font-game font-black text-[10px] uppercase px-2 py-0.5 rounded-md bg-[#35C5E8]/20 text-[#35C5E8] border border-[#35C5E8]/40 inline-flex items-center gap-1">
                    <Globe className="w-3 h-3" />
                    OVERSEAS
                  </span>
                )}
              </div>

              <h2 className="font-display text-3xl sm:text-4xl text-white uppercase tracking-wide leading-none">
                {player.name}
              </h2>
              <p className="text-xs sm:text-sm text-white/75 font-medium mt-1">
                {player.subRole || player.battingStyle}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 text-xs">
                <div className="bg-[#101C32] rounded-xl px-2.5 py-1.5 border border-white/10">
                  <span className="text-[10px] text-white/50 block">Nationality</span>
                  <strong className="text-white">{player.nationality}</strong>
                </div>
                <div className="bg-[#101C32] rounded-xl px-2.5 py-1.5 border border-white/10">
                  <span className="text-[10px] text-white/50 block">Capped Status</span>
                  <strong className="text-white">
                    {player.cappedStatus || 'Capped'}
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

          {/* Styles & Auction Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#071B35]/80 border border-white/10 rounded-2xl p-3.5 space-y-2">
              <h3 className="font-game font-black text-xs uppercase tracking-wider text-[#35C5E8] flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                Playing Profile
              </h3>
              <div className="text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Primary Role</span>
                  <span className="text-white font-semibold text-right">
                    {player.role}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Batting Style</span>
                  <span className="text-white font-semibold text-right">
                    {player.battingStyle}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Bowling Style</span>
                  <span className="text-white font-semibold text-right">
                    {player.bowlingStyle || 'Unavailable'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Age</span>
                  <span className="text-white font-semibold text-right">
                    {typeof player.age === 'number' ? `${player.age} yrs` : 'Unavailable'}
                  </span>
                </div>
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
                Auction Status &amp; Valuation
              </h3>
              <div className="text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-white/55">Auction Status</span>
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
                  <span className="font-numbers font-bold text-[#FFC94A]">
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
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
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
                {status === 'UNSOLD' && (
                  <div className="pt-2 border-t border-white/10 text-[11px] text-[#FF9CA3] font-game">
                    {player.cappedStatus === 'Uncapped'
                      ? 'Unsold (Uncapped players are excluded from Set O per auction rules).'
                      : 'Unsold — Recorded in Set O (Dynamic Unsold Players Log).'}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Verified Batting & Bowling Stats Section */}
          <div className="bg-[#071B35]/80 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-game font-black text-xs uppercase tracking-wider text-[#B8F34A] flex items-center gap-1.5">
                <BarChart2 className="w-3.5 h-3.5" />
                Verified Career Statistics
              </h3>
              <span className="text-[10px] font-game text-white/50">
                {stats?.source ? `${stats.source}` : 'Verified dataset unavailable'}
              </span>
            </div>

            {!stats && (
              <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-[#FFC94A]/10 border border-[#FFC94A]/30 text-[11px] font-game text-[#FFC94A]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Verified match statistics are unavailable for this player. Missing metrics are labeled clearly rather than estimated.
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-[#101C32] rounded-xl p-2 border border-white/10">
                <span className="text-[9px] text-white/50 uppercase block">Matches</span>
                <span className="font-numbers font-bold text-white">
                  {statValueOrUnavailable(stats?.matches)}
                </span>
              </div>
              <div className="bg-[#101C32] rounded-xl p-2 border border-white/10">
                <span className="text-[9px] text-white/50 uppercase block">Runs / Avg</span>
                <span className="font-numbers font-bold text-white">
                  {stats && typeof stats.runs === 'number'
                    ? `${stats.runs} (${statValueOrUnavailable(stats.average)})`
                    : 'Unavailable'}
                </span>
              </div>
              <div className="bg-[#101C32] rounded-xl p-2 border border-white/10">
                <span className="text-[9px] text-white/50 uppercase block">Strike Rate</span>
                <span className="font-numbers font-bold text-white">
                  {statValueOrUnavailable(stats?.strikeRate)}
                </span>
              </div>
              <div className="bg-[#101C32] rounded-xl p-2 border border-white/10">
                <span className="text-[9px] text-white/50 uppercase block">Wickets / Eco</span>
                <span className="font-numbers font-bold text-white">
                  {stats && typeof stats.wickets === 'number'
                    ? `${stats.wickets} (${statValueOrUnavailable(stats.economy)})`
                    : 'Unavailable'}
                </span>
              </div>
            </div>
          </div>

          {/* Scout Evaluation Summary (when provided) */}
          {insight && (
            <div className="bg-[#071B35]/80 border border-[#35C5E8]/35 rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-game font-black text-xs uppercase tracking-wider text-[#35C5E8]">
                  Scout Evaluation • {insight.overallQualityScore}/100 ({insight.confidenceLevel} confidence)
                </span>
                <span className="font-numbers text-[11px] text-white/60">
                  Recent Form: {insight.recentFormScore ?? 'Unavailable'}
                </span>
              </div>
              <p className="text-white/80 leading-relaxed">{insight.explanation}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="text-[10px] font-game font-black uppercase text-[#B8F34A] block mb-0.5">
                    Strengths
                  </span>
                  <ul className="space-y-0.5 text-[11px] text-white/75">
                    {insight.strengths.map((s) => (
                      <li key={s}>+ {s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <span className="text-[10px] font-game font-black uppercase text-[#FF8138] block mb-0.5">
                    Limitations
                  </span>
                  <ul className="space-y-0.5 text-[11px] text-white/65">
                    {insight.concerns.length > 0 ? (
                      insight.concerns.map((c) => <li key={c}>- {c}</li>)
                    ) : (
                      <li>No major data flags.</li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {player.pricingReason && (
            <div className="bg-[#071B35]/70 border border-white/10 rounded-2xl p-3.5 text-xs">
              <span className="font-game font-black text-[10px] uppercase tracking-wider text-[#35C5E8] block mb-1">
                VALUATION NOTE
              </span>
              <p className="text-white/80 leading-relaxed">{player.pricingReason}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
