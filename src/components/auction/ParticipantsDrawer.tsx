'use client';

import React, { useState, useEffect } from 'react';
import { X, Users, Crown, Copy, Check, Wifi, WifiOff } from 'lucide-react';
import type { PublicParticipant } from '@/lib/services/room-service';
import type { AuctionFranchiseState, LiveAuctionStatus } from '@/lib/realtime/auction-types';
import type { SocketConnectionStatus } from '@/lib/realtime/use-room-socket';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { getPublicFranchisePersonality } from '@/lib/ai/franchise-personalities';
import { getFranchiseById } from '@/lib/franchises';
import { formatCrores } from '@/lib/utils';
import { useAudio } from '@/context/AudioContext';

interface ParticipantsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode: string;
  roomName: string;
  isDemo: boolean;
  isSinglePlayer?: boolean;
  aiDifficulty?: string | null;
  auctionStatus: LiveAuctionStatus;
  connectionStatus: SocketConnectionStatus;
  participants: PublicParticipant[];
  currentParticipantId: string | null;
  franchises: AuctionFranchiseState[];
}

export function ParticipantsDrawer({
  isOpen,
  onClose,
  roomCode,
  roomName,
  isDemo,
  isSinglePlayer = false,
  aiDifficulty,
  auctionStatus,
  connectionStatus,
  participants,
  currentParticipantId,
  franchises,
}: ParticipantsDrawerProps) {
  const { playSound } = useAudio();
  const [copied, setCopied] = useState(false);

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

  if (!isOpen) return null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      playSound('selection');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const onlineCount = participants.filter((p) => p.isOnline).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
        onClick={() => {
          playSound('button-click');
          onClose();
        }}
      />

      <aside
        aria-label="Room Participants"
        className="relative z-10 w-full max-w-sm h-full bg-[#071B35]/95 backdrop-blur-xl border-l-2 border-[#35C5E8]/50 shadow-[-20px_0_60px_rgba(0,0,0,0.85)] flex flex-col animate-in slide-in-from-right duration-200"
      >
        {/* Header */}
        <div className="p-4 border-b border-white/15 bg-[#051225] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#35C5E8]" />
              <span className="font-game font-black text-xs uppercase tracking-wider text-[#35C5E8]">
                ROOM MANAGERS
              </span>
            </div>
            <h2 className="font-display text-2xl text-white uppercase tracking-wide truncate mt-0.5">
              {roomName}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              playSound('button-click');
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white hover:border-[#FF8138] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Close participants panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Room Code & Status Summary */}
        <div className="p-4 border-b border-white/10 space-y-2.5">
          <div className="flex items-center justify-between bg-[#101C32] border border-white/15 rounded-xl p-2.5">
            <div>
              <span className="text-[10px] font-game uppercase text-white/50 block">
                ROOM CODE
              </span>
              <span className="font-numbers font-black text-base text-[#FFC94A] tracking-widest">
                #{roomCode}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="arcade-btn arcade-btn-dark px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#B8F34A]" />
                  <span className="text-[#B8F34A]">COPIED</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#35C5E8]" />
                  <span>COPY</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-[#101C32]/80 border border-white/10 rounded-xl px-3 py-2">
              <span className="text-[10px] text-white/50 block">Auction Status</span>
              <span className="font-game font-black text-[#B8F34A] uppercase">
                {auctionStatus}
              </span>
            </div>
            <div className="bg-[#101C32]/80 border border-white/10 rounded-xl px-3 py-2">
              <span className="text-[10px] text-white/50 block">Sync Status</span>
              <span className="font-game font-black uppercase flex items-center gap-1">
                {isDemo ? (
                  <span className="text-[#FF8138]">DEMO MODE</span>
                ) : isSinglePlayer ? (
                  <span className="text-[#35C5E8]">
                    SOLO ({aiDifficulty ? aiDifficulty.toUpperCase() : 'AI'})
                  </span>
                ) : connectionStatus === 'connected' ? (
                  <span className="text-[#B8F34A] flex items-center gap-1">
                    <Wifi className="w-3 h-3" /> LIVE
                  </span>
                ) : (
                  <span className="text-[#FF5D68] flex items-center gap-1">
                    <WifiOff className="w-3 h-3" /> {connectionStatus.toUpperCase()}
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Participant List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {isDemo ? (
            <div className="rounded-2xl border border-[#FF8138]/40 bg-[#FF8138]/10 p-4 text-left space-y-1.5">
              <span className="font-game font-black text-xs uppercase text-[#FF8138] block">
                SOLO INTERACTIVE DEMO
              </span>
              <p className="text-xs text-white/75 leading-relaxed">
                You are playing in local Demo Mode. Create or join a multiplayer room from the lobby to play with real friends in real time!
              </p>
            </div>
          ) : participants.length === 0 ? (
            <div className="text-center py-8 text-xs text-white/50 font-game">
              No participants found in this room.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-[11px] font-game text-white/60 mb-1">
                <span>PARTICIPANTS ({participants.length})</span>
                <span className="text-[#B8F34A]">{onlineCount} ONLINE</span>
              </div>

              {participants.map((p) => {
                const isMe = p.id === currentParticipantId;
                const franchiseState = franchises.find(
                  (f) => f.id === p.selectedFranchise || f.participantId === p.id
                );
                const meta = p.selectedFranchise
                  ? getFranchiseById(p.selectedFranchise)
                  : undefined;
                const personality =
                  isSinglePlayer && p.isAi && p.selectedFranchise
                    ? getPublicFranchisePersonality(p.selectedFranchise)
                    : null;

                return (
                  <div
                    key={p.id}
                    className={`p-3 rounded-2xl border-2 transition-colors ${
                      isMe
                        ? 'bg-[#0C213E]'
                        : p.isOnline
                        ? 'bg-[#101C32] border-white/15'
                        : 'bg-[#101C32]/50 border-white/10 opacity-75'
                    }`}
                    style={
                      meta
                        ? { borderColor: isMe ? meta.primaryColor : `${meta.primaryColor}55` }
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {meta ? (
                          <FranchiseBadge
                            shortName={meta.shortName}
                            primaryColor={meta.primaryColor}
                            secondaryColor={meta.secondaryColor}
                            textColor={meta.textColor}
                            size="sm"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-xl bg-[#071B35] border border-white/20 flex items-center justify-center text-xs font-game text-white/50">
                            ?
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-game font-black text-xs text-white truncate">
                              {p.displayName}
                            </span>
                            {isMe && !p.isAi && (
                              <span className="text-[9px] font-game font-black px-1.5 py-0.2 rounded bg-[#35C5E8] text-[#071B35]">
                                YOU
                              </span>
                            )}
                            {p.isAi && (
                              <span className="text-[9px] font-game font-black px-1.5 py-0.2 rounded bg-[#FF8138] text-[#071B35]">
                                AI{p.aiDifficulty ? ` • ${p.aiDifficulty.toUpperCase()}` : ''}
                              </span>
                            )}
                            {p.isHost && !p.isAi && (
                              <span className="text-[9px] font-game font-black px-1.5 py-0.2 rounded bg-[#FFC94A] text-[#071B35] inline-flex items-center gap-0.5">
                                <Crown className="w-2.5 h-2.5" />
                                HOST
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-white/60 block truncate">
                            {meta ? meta.name : 'No franchise selected'}
                            {p.isAi && p.aiIdentifier ? ` • ${p.aiIdentifier}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-game font-bold uppercase ${
                            p.isOnline ? 'text-[#B8F34A]' : 'text-[#FF5D68]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              p.isOnline ? 'bg-[#B8F34A]' : 'bg-[#FF5D68]'
                            }`}
                          />
                          {p.isOnline ? 'Online' : 'Offline'}
                        </span>
                        {franchiseState && (
                          <span className="block font-numbers text-[10px] text-[#35C5E8] mt-0.5">
                            {formatCrores(franchiseState.purse)} • {franchiseState.slotsFilled}/{franchiseState.totalSlots}
                          </span>
                        )}
                      </div>
                    </div>

                    {personality && (
                      <div className="mt-2 pt-2 border-t border-white/10 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-game font-bold text-[#FFC94A]">
                            {personality.personalityName}
                          </span>
                          <span className="text-[8px] font-game uppercase text-white/45">
                            Fictional AI Profile • {personality.responseStyle}
                          </span>
                        </div>
                        <p className="text-[10px] text-white/65 leading-snug">
                          {personality.shortDescription}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {personality.strategicTendencies.map((t) => (
                            <span
                              key={t}
                              className="text-[8px] font-game px-1.5 py-0.2 rounded bg-[#071B35] border border-white/10 text-[#35C5E8]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
