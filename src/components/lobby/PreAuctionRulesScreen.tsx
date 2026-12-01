'use client';

import React from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Shield,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { isRulesVersionCurrent, PRE_AUCTION_RULES } from '@/lib/auction-rules';
import { getFranchiseById } from '@/lib/franchises';
import type { PublicParticipant, PublicRoomSnapshot } from '@/lib/services/room-service';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { useAudio } from '@/context/AudioContext';

interface PreAuctionRulesScreenProps {
  room: PublicRoomSnapshot;
  currentParticipant: PublicParticipant;
  isAcknowledging: boolean;
  isTogglingReady: boolean;
  onAcknowledgeChange: (acknowledged: boolean) => void;
  onToggleReady: () => void;
  onGoToFranchises: () => void;
  onGoToSets?: () => void;
  onBackToLobby: () => void;
}

export function PreAuctionRulesScreen({
  room,
  currentParticipant,
  isAcknowledging,
  isTogglingReady,
  onAcknowledgeChange,
  onToggleReady,
  onGoToFranchises,
  onGoToSets,
  onBackToLobby,
}: PreAuctionRulesScreenProps) {
  const { playSound } = useAudio();

  const hasAcknowledgedCurrentVersion =
    currentParticipant.rulesAcknowledged &&
    isRulesVersionCurrent(
      currentParticipant.acknowledgedRulesVersion,
      room.rulesVersion
    );

  const acknowledgedParticipants = room.participants.filter(
    (p) =>
      p.rulesAcknowledged &&
      isRulesVersionCurrent(p.acknowledgedRulesVersion, room.rulesVersion)
  );
  const pendingParticipants = room.participants.filter(
    (p) =>
      !p.rulesAcknowledged ||
      !isRulesVersionCurrent(p.acknowledgedRulesVersion, room.rulesVersion)
  );

  const userFranchise = getFranchiseById(currentParticipant.selectedFranchise);
  const canMarkReady =
    Boolean(currentParticipant.selectedFranchise) &&
    hasAcknowledgedCurrentVersion &&
    !isTogglingReady &&
    !isAcknowledging;

  return (
    <section
      aria-label="Auction Rules and How To Play"
      className="space-y-6"
      data-testid="pre-auction-rules-screen"
    >
      {/* Header Banner */}
      <div className="game-card-elevated p-5 sm:p-7 border-2 border-[#FFC94A]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <BookOpen className="w-4 h-4 text-[#FFC94A]" />
            <span className="font-game text-xs font-black tracking-widest text-[#FFC94A] uppercase">
              MANDATORY PRE-AUCTION BRIEFING • ROOM #{room.code}
            </span>
          </div>
          <h2 className="font-display text-3xl sm:text-5xl text-white uppercase tracking-wide leading-none">
            AUCTION RULES &amp; HOW TO PLAY
          </h2>
          <p className="text-xs sm:text-sm text-white/75 mt-2 max-w-2xl">
            Every participant must read and acknowledge the official IPL Bid Wars rules before the host can launch the auction.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <div className="bg-[#071B35] border border-white/15 rounded-2xl px-4 py-2.5 text-center">
            <span className="text-[10px] font-game uppercase text-white/50 block">
              ACKNOWLEDGED
            </span>
            <span className="font-numbers font-black text-xl text-[#B8F34A]">
              {acknowledgedParticipants.length} / {room.participants.length}
            </span>
          </div>
          {onGoToSets && (
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                onGoToSets();
              }}
              className="arcade-btn arcade-btn-dark px-3.5 py-2.5 text-xs uppercase text-[#35C5E8] border-[#35C5E8]/40"
            >
              ← Player Sets
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onBackToLobby();
            }}
            className="arcade-btn arcade-btn-dark px-4 py-2.5 text-xs uppercase"
          >
            Participants
          </button>
        </div>
      </div>

      {/* 10 Official Rules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PRE_AUCTION_RULES.map((rule) => (
          <div
            key={rule.number}
            className="game-card p-4 sm:p-5 border border-white/15 bg-[#071B35]/90 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-[#FFC94A]/15 border border-[#FFC94A]/40 font-game font-black text-[10px] uppercase tracking-wider text-[#FFC94A]">
                  RULE {rule.number}
                </span>
                {rule.number === 1 && (
                  <span className="font-numbers font-black text-xs text-[#B8F34A]">
                    ₹{room.purse} CRORE
                  </span>
                )}
                {rule.number === 4 && (
                  <span className="font-numbers font-bold text-xs text-[#35C5E8]">
                    {room.timerSeconds}s TIMER
                  </span>
                )}
              </div>

              <h3 className="font-game font-black text-sm sm:text-base text-white uppercase tracking-wide mb-1">
                {rule.title}
              </h3>
              <p className="text-xs font-game font-bold text-[#35C5E8] mb-2">
                {rule.summary}
              </p>

              <ul className="space-y-1.5 text-xs text-white/75 leading-relaxed">
                {rule.details.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-[#B8F34A] font-black mt-0.5">•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {rule.number === 3 && (
              <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap gap-1.5 text-[10px] font-numbers font-bold">
                <span className="px-2 py-0.5 rounded bg-[#101C32] border border-[#35C5E8]/35 text-[#35C5E8]">
                  ₹50 L → ₹60 L
                </span>
                <span className="px-2 py-0.5 rounded bg-[#101C32] border border-[#35C5E8]/35 text-[#35C5E8]">
                  ₹90 L → ₹1 Cr
                </span>
                <span className="px-2 py-0.5 rounded bg-[#101C32] border border-[#B8F34A]/35 text-[#B8F34A]">
                  ₹1 Cr → ₹1.25 Cr
                </span>
                <span className="px-2 py-0.5 rounded bg-[#101C32] border border-[#B8F34A]/35 text-[#B8F34A]">
                  ₹1.75 Cr → ₹2 Cr
                </span>
                <span className="px-2 py-0.5 rounded bg-[#101C32] border border-[#B8F34A]/35 text-[#B8F34A]">
                  ₹2 Cr → ₹2.25 Cr
                </span>
              </div>
            )}

            {rule.number === 7 && (
              <div className="mt-3 pt-3 border-t border-white/10 text-[10px] font-numbers font-bold text-[#FFC94A]">
                A → B → C → D → E → F → G → H → I → J → K → L → M → N → P (+ Set O Unsold Stage)
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Rules Acknowledgement & Ready Control Box */}
      <div className="game-card-elevated p-5 sm:p-7 border-2 border-[#B8F34A]/60 bg-[#071B35]/95 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <h3 className="font-game font-black text-sm sm:text-base text-white uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#B8F34A]" />
              <span>PARTICIPANT RULES ACKNOWLEDGEMENT</span>
            </h3>
            <p className="text-xs text-white/70 mt-1">
              <strong className="text-[#B8F34A]">
                {acknowledgedParticipants.length} Acknowledged
              </strong>{' '}
              •{' '}
              <strong
                className={
                  pendingParticipants.length > 0
                    ? 'text-[#FF8138]'
                    : 'text-[#B8F34A]'
                }
              >
                {pendingParticipants.length} Pending
              </strong>{' '}
              {pendingParticipants.length > 0 && (
                <span className="text-[#FF8138] font-bold">
                  ({pendingParticipants.map((p) => p.displayName).join(', ')})
                </span>
              )}{' '}
              — Acknowledgement is saved to the room database and preserved across reconnections.
            </p>
          </div>

          {userFranchise && (
            <div
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl border bg-[#101C32]"
              style={{ borderColor: userFranchise.primaryColor }}
            >
              <FranchiseBadge
                shortName={userFranchise.shortName}
                primaryColor={userFranchise.primaryColor}
                secondaryColor={userFranchise.secondaryColor}
                textColor={userFranchise.textColor}
                size="sm"
              />
              <div className="text-left">
                <span className="font-game font-black text-xs text-white block leading-tight">
                  {currentParticipant.displayName}
                </span>
                <span className="text-[10px] font-game text-white/70">
                  {userFranchise.name} ({userFranchise.shortName})
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Live per-participant acknowledgement chips */}
        <div className="flex flex-wrap gap-2">
          {room.participants.map((p) => {
            const pAck =
              p.rulesAcknowledged &&
              isRulesVersionCurrent(p.acknowledgedRulesVersion, room.rulesVersion);
            const f = getFranchiseById(p.selectedFranchise);
            return (
              <div
                key={p.id}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-game ${
                  pAck
                    ? 'bg-[#B8F34A]/12 border-[#B8F34A]/50 text-[#B8F34A]'
                    : 'bg-[#FF8138]/12 border-[#FF8138]/40 text-[#FF8138]'
                }`}
              >
                {pAck ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="font-black text-white">{p.displayName}</span>
                {f && (
                  <span
                    className="px-1.5 py-0.2 rounded text-[10px] font-black"
                    style={{
                      backgroundColor: f.primaryColor,
                      color: f.textColor,
                    }}
                  >
                    {f.shortName}
                  </span>
                )}
                <span className="text-[10px] uppercase font-bold">
                  {pAck ? 'Acknowledged' : 'Pending'}
                </span>
              </div>
            );
          })}
        </div>

        {!currentParticipant.selectedFranchise && (
          <div className="p-3.5 rounded-2xl bg-[#FFC94A]/15 border border-[#FFC94A]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-game text-[#FFC94A]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                You must select one of the 10 franchises before marking yourself ready for the auction.
              </span>
            </div>
            <button
              type="button"
              onClick={onGoToFranchises}
              className="arcade-btn arcade-btn-dark px-4 py-1.5 text-xs text-[#35C5E8] border-[#35C5E8]/50 shrink-0"
            >
              Select Franchise
            </button>
          </div>
        )}

        {/* Required Acknowledgement Checkbox + READY FOR AUCTION CTA */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2">
          <label className="flex items-center gap-3 cursor-pointer select-none p-3.5 rounded-2xl bg-[#101C32] border-2 border-white/15 hover:border-[#B8F34A]/60 transition-colors flex-1">
            <input
              type="checkbox"
              checked={hasAcknowledgedCurrentVersion}
              disabled={isAcknowledging}
              onChange={(e) => {
                playSound('button-click');
                onAcknowledgeChange(e.target.checked);
              }}
              className="w-5 h-5 accent-[#B8F34A] rounded cursor-pointer shrink-0"
            />
            <span className="font-game font-bold text-xs sm:text-sm text-white">
              I have read and understood the auction rules.
            </span>
            {isAcknowledging && (
              <Loader2 className="w-4 h-4 animate-spin text-[#B8F34A] ml-auto shrink-0" />
            )}
          </label>

          <button
            type="button"
            disabled={!canMarkReady}
            onClick={() => {
              playSound('button-click');
              onToggleReady();
            }}
            data-testid="ready-for-auction-btn"
            className={`arcade-btn py-4 px-7 text-sm sm:text-base font-black uppercase tracking-wider flex items-center justify-center gap-2.5 shrink-0 transition-all ${
              !canMarkReady
                ? 'bg-white/10 text-white/40 border-white/10 cursor-not-allowed shadow-none'
                : currentParticipant.isReady
                ? 'arcade-btn-dark border-[#B8F34A] text-[#B8F34A] cursor-pointer'
                : 'arcade-btn-green cursor-pointer shadow-[0_6px_0_#5E9911,0_12px_28px_rgba(184,243,74,0.4)]'
            }`}
          >
            {isTogglingReady ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : currentParticipant.isReady ? (
              <>
                <Check className="w-5 h-5 stroke-[3]" />
                <span>READY FOR AUCTION (LOCKED IN)</span>
              </>
            ) : (
              <>
                <Shield className="w-5 h-5 text-[#071B35]" />
                <span>READY FOR AUCTION</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
