'use client';

import React, { useState } from 'react';
import { X, Trophy, BarChart3, Users, Wallet } from 'lucide-react';
import type { Player } from '@/lib/types';
import type { AuctionFranchiseState } from '@/lib/realtime/auction-types';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface FinalAuctionSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode: string;
  franchises: AuctionFranchiseState[];
  playersCatalog: Player[];
  userFranchiseId?: string | null;
  isFinalCompleted: boolean;
}

export function FinalAuctionSummaryModal({
  isOpen,
  onClose,
  roomCode,
  franchises,
  playersCatalog,
  userFranchiseId,
  isFinalCompleted,
}: FinalAuctionSummaryModalProps) {
  const { playSound } = useAudio();
  const [view, setView] = useState<'comparison' | 'squads'>('comparison');
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    userFranchiseId || franchises[0]?.id || ''
  );

  if (!isOpen) return null;

  const playerMap = new Map(playersCatalog.map((p) => [p.id, p]));
  const activeFranchise =
    franchises.find((f) => f.id === selectedTeamId) || franchises[0];

  const getRoleCounts = (f: AuctionFranchiseState) => {
    const counts = {
      Batter: 0,
      Bowler: 0,
      Spinner: 0,
      'All-Rounder': 0,
      Wicketkeeper: 0,
    };
    for (const item of f.purchasedPlayers) {
      const p = playerMap.get(item.playerId);
      if (p && p.role in counts) {
        counts[p.role] += 1;
      }
    }
    return counts;
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Final Squads and Team Comparison"
      data-testid="final-auction-summary-modal"
    >
      <div
        className="fixed inset-0 bg-[#050E1D]/88 backdrop-blur-md"
        onClick={() => {
          playSound('button-click');
          onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-6xl game-card-elevated border-2 border-[#FFC94A]/60 shadow-[0_24px_80px_rgba(0,0,0,0.92)] overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#071B35] border-b border-white/15 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-[#FFC94A]" />
            <div>
              <span className="font-game font-black text-[10px] uppercase tracking-widest text-[#FFC94A] block">
                {isFinalCompleted ? 'FINAL SQUAD SUMMARY' : 'LIVE TEAM COMPARISON'} • #{roomCode}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide leading-none">
                FRANCHISE SQUADS &amp; BUDGET COMPARISON
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close team comparison"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* View Switcher */}
        <div className="px-4 sm:px-6 pt-3 pb-2 bg-[#051225] border-b border-white/10 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setView('comparison')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-game font-black uppercase flex items-center gap-1.5 cursor-pointer ${
              view === 'comparison'
                ? 'bg-[#B8F34A] text-[#071B35]'
                : 'bg-[#101C32] text-white/70 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>TEAM COMPARISON ({franchises.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setView('squads')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-game font-black uppercase flex items-center gap-1.5 cursor-pointer ${
              view === 'squads'
                ? 'bg-[#35C5E8] text-[#071B35]'
                : 'bg-[#101C32] text-white/70 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>FINAL SQUADS</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {view === 'comparison' ? (
            <>
              {/* Comparison Table */}
              <div className="game-card overflow-hidden border border-white/15 bg-[#071B35]/90">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-game">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#051225] text-[10px] uppercase tracking-wider text-white/60">
                        <th className="py-2.5 px-3.5">Franchise</th>
                        <th className="py-2.5 px-3.5">Username</th>
                        <th className="py-2.5 px-3.5 text-right">Start Purse</th>
                        <th className="py-2.5 px-3.5 text-right">Total Spent</th>
                        <th className="py-2.5 px-3.5 text-right">Remaining</th>
                        <th className="py-2.5 px-3.5 text-center">Players</th>
                        <th className="py-2.5 px-3.5 text-center">OS</th>
                        <th className="py-2.5 px-3.5 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {franchises.map((f) => {
                        const isMe = f.id === userFranchiseId;
                        return (
                          <tr
                            key={f.id}
                            className={isMe ? 'bg-white/5' : 'hover:bg-white/5'}
                          >
                            <td className="py-2.5 px-3.5">
                              <div className="flex items-center gap-2.5">
                                <FranchiseBadge
                                  shortName={f.shortName}
                                  primaryColor={f.primaryColor}
                                  secondaryColor={f.secondaryColor}
                                  textColor={f.textColor}
                                  size="xs"
                                />
                                <div>
                                  <span className="font-black text-white block leading-tight">
                                    {f.name}
                                  </span>
                                  <span className="text-[10px] text-white/55">
                                    {f.shortName}
                                    {isMe && !f.isAi ? ' • YOUR TEAM' : ''}
                                    {f.isAi
                                      ? ` • AI (${f.aiDifficulty?.toUpperCase() ?? 'CPU'})`
                                      : ''}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5 text-white/85 font-bold">
                              {f.managerName || '—'}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-numbers text-white/75">
                              {formatCrores(f.initialPurse)}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-numbers font-bold text-[#FFC94A]">
                              {formatCrores(f.spent)}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-numbers font-black text-[#B8F34A]">
                              {formatCrores(f.purse)}
                            </td>
                            <td className="py-2.5 px-3.5 text-center font-numbers text-white">
                              {f.slotsFilled} / {f.totalSlots}
                            </td>
                            <td className="py-2.5 px-3.5 text-center font-numbers text-[#35C5E8]">
                              {f.overseasFilled} / {f.maxOverseas}
                            </td>
                            <td className="py-2.5 px-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTeamId(f.id);
                                  setView('squads');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#101C32] border border-white/20 hover:border-[#35C5E8] text-[10px] font-black text-[#35C5E8] cursor-pointer"
                              >
                                View Squad
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Franchise Colour Comparison Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {franchises.map((f) => {
                  const counts = getRoleCounts(f);
                  const spentPct =
                    f.initialPurse > 0
                      ? Math.min(100, Math.round((f.spent / f.initialPurse) * 100))
                      : 0;
                  return (
                    <div
                      key={f.id}
                      className="game-card p-4 border-2 bg-[#071B35]/95 relative overflow-hidden flex flex-col justify-between"
                      style={{ borderColor: f.primaryColor }}
                    >
                      <div
                        className="absolute top-0 inset-x-0 h-1.5"
                        style={{
                          background: `linear-gradient(90deg, ${f.primaryColor}, ${f.secondaryColor})`,
                        }}
                      />
                      <div>
                        <div className="flex items-center justify-between gap-2 mt-1 mb-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FranchiseBadge
                              shortName={f.shortName}
                              primaryColor={f.primaryColor}
                              secondaryColor={f.secondaryColor}
                              textColor={f.textColor}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <h3 className="font-game font-black text-sm text-white uppercase truncate">
                                  {f.name}
                                </h3>
                                {f.id === userFranchiseId && !f.isAi && (
                                  <span className="text-[8px] font-game font-black px-1.5 py-0.2 rounded bg-[#35C5E8] text-[#071B35] shrink-0">
                                    YOU
                                  </span>
                                )}
                                {f.isAi && (
                                  <span className="text-[8px] font-game font-black px-1.5 py-0.2 rounded bg-[#FF8138] text-[#071B35] shrink-0">
                                    AI
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-game text-white/65">
                                {f.managerName || 'Manager'} • {f.slotsFilled}/{f.totalSlots} Players
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="bg-[#101C32] rounded-xl p-2.5 border border-white/10 space-y-1.5 text-xs mb-3">
                          <div className="flex justify-between">
                            <span className="text-white/55">Starting Purse</span>
                            <span className="font-numbers font-bold text-white/80">
                              {formatCrores(f.initialPurse)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-white/55">Remaining Purse</span>
                            <span className="font-numbers font-black text-[#B8F34A]">
                              {formatCrores(f.purse)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-white/55">Total Spent</span>
                            <span className="font-numbers font-bold text-[#FFC94A]">
                              {formatCrores(f.spent)} ({spentPct}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#071B35] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${spentPct}%`,
                                backgroundColor: f.primaryColor,
                              }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-5 gap-1 text-center text-[10px] font-numbers mb-3">
                          {[
                            ['BAT', counts.Batter],
                            ['PACE', counts.Bowler],
                            ['SPIN', counts.Spinner],
                            ['ALL', counts['All-Rounder']],
                            ['WK', counts.Wicketkeeper],
                          ].map(([lbl, val]) => (
                            <div
                              key={lbl}
                              className="bg-[#101C32] rounded-lg py-1 border border-white/10"
                            >
                              <span className="block text-[8px] text-white/50 font-game">
                                {lbl}
                              </span>
                              <span className="font-black text-white">{val}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTeamId(f.id);
                          setView('squads');
                        }}
                        className="arcade-btn arcade-btn-dark w-full py-2 text-[11px]"
                        style={{ borderColor: f.secondaryColor }}
                      >
                        INSPECT {f.shortName} SQUAD ({f.purchasedPlayers.length})
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Franchise Selector Pills */}
              <div className="flex flex-wrap gap-2">
                {franchises.map((f) => {
                  const active = activeFranchise?.id === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedTeamId(f.id)}
                      className={`px-3 py-1.5 rounded-xl border-2 text-xs font-game font-black flex items-center gap-2 cursor-pointer transition-all ${
                        active ? 'scale-105' : 'opacity-75 hover:opacity-100'
                      }`}
                      style={{
                        backgroundColor: active ? f.primaryColor : '#071B35',
                        borderColor: active ? f.secondaryColor : 'rgba(255,255,255,0.15)',
                        color: active ? f.textColor : '#FFFFFF',
                      }}
                    >
                      <span>{f.shortName}</span>
                      <span className="font-numbers text-[10px] opacity-85">
                        ({f.purchasedPlayers.length})
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeFranchise && (
                <div
                  className="game-card p-5 border-2 bg-[#071B35]/95 space-y-4"
                  style={{ borderColor: activeFranchise.primaryColor }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
                    <div className="flex items-center gap-3">
                      <FranchiseBadge
                        shortName={activeFranchise.shortName}
                        primaryColor={activeFranchise.primaryColor}
                        secondaryColor={activeFranchise.secondaryColor}
                        textColor={activeFranchise.textColor}
                        size="md"
                      />
                      <div>
                        <h3 className="font-display text-2xl text-white uppercase tracking-wide">
                          {activeFranchise.name} ({activeFranchise.shortName})
                        </h3>
                        <p className="text-xs font-game text-white/70">
                          Username:{' '}
                          <strong className="text-white">
                            {activeFranchise.managerName || '—'}
                          </strong>{' '}
                          • Players Purchased:{' '}
                          <strong className="text-[#35C5E8]">
                            {activeFranchise.slotsFilled}/{activeFranchise.totalSlots}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-numbers">
                      <div className="bg-[#101C32] px-3 py-2 rounded-xl border border-white/10">
                        <span className="text-[9px] font-game text-white/50 block">
                          TOTAL SPENT
                        </span>
                        <span className="font-black text-[#FFC94A]">
                          {formatCrores(activeFranchise.spent)}
                        </span>
                      </div>
                      <div className="bg-[#101C32] px-3 py-2 rounded-xl border border-white/10">
                        <span className="text-[9px] font-game text-white/50 block">
                          REMAINING
                        </span>
                        <span className="font-black text-[#B8F34A] flex items-center gap-1">
                          <Wallet className="w-3 h-3" />
                          {formatCrores(activeFranchise.purse)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {activeFranchise.purchasedPlayers.length === 0 ? (
                    <div className="py-8 text-center text-xs font-game text-white/50">
                      No players purchased by {activeFranchise.name} yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {activeFranchise.purchasedPlayers.map((entry, idx) => {
                        const p = playerMap.get(entry.playerId);
                        if (!p) return null;
                        return (
                          <div
                            key={entry.playerId}
                            className="p-3 rounded-xl bg-[#101C32] border border-white/12 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-game font-black text-xs text-white block truncate">
                                {idx + 1}. {p.name}
                              </span>
                              <span className="text-[10px] font-game text-white/60">
                                {p.role} • {p.nationality}
                              </span>
                            </div>
                            <span className="font-numbers font-black text-xs text-[#B8F34A] shrink-0">
                              {formatCrores(entry.price)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
