'use client';

import React from 'react';
import { Franchise } from '@/lib/types';
import { formatCrores, cn } from '@/lib/utils';
import { Check, Lock, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface FranchiseCardProps {
  franchise: Franchise;
  isSelected?: boolean;
  isClaimedByOther?: boolean;
  claimedByCurrentUser?: boolean;
  onSelect?: (franchise: Franchise) => void;
  showPurse?: boolean;
  compact?: boolean;
}

export function FranchiseCard({
  franchise,
  isSelected = false,
  isClaimedByOther = false,
  claimedByCurrentUser = false,
  onSelect,
  showPurse = true,
  compact = false,
}: FranchiseCardProps) {
  return (
    <div
      className={cn(
        'relative bg-[#131924] rounded-2xl border transition-all duration-200 overflow-hidden flex flex-col justify-between group',
        isSelected
          ? 'border-[#CCFF00] shadow-[0_0_25px_rgba(204,255,0,0.25)] ring-1 ring-[#CCFF00]'
          : isClaimedByOther
          ? 'border-[#1E2838] opacity-60 bg-[#0E131C]'
          : 'border-[#1E2838] hover:border-[#2A384E] hover:bg-[#161D2B]'
      )}
    >
      {/* Top Banner with Team Primary Color */}
      <div
        className="h-2 w-full transition-all"
        style={{
          background: `linear-gradient(90deg, ${franchise.primaryColor}, ${franchise.secondaryColor || '#080B10'})`,
        }}
      />

      <div className={cn('p-5 flex-1 flex flex-col justify-between', compact && 'p-3.5')}>
        <div>
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm tracking-wider shadow-inner border border-white/20"
                style={{
                  backgroundColor: franchise.primaryColor,
                  color: franchise.textColor || '#FFFFFF',
                }}
              >
                {franchise.shortName}
              </div>
              <div>
                <h3 className="font-extrabold text-white text-base leading-tight group-hover:text-[#CCFF00] transition-colors">
                  {franchise.name}
                </h3>
                <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
                  <MapPin className="w-3 h-3 text-slate-500" />
                  <span>{franchise.city}</span>
                </div>
              </div>
            </div>

            {/* Status indicator badge */}
            {claimedByCurrentUser ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#CCFF00]/20 text-[#CCFF00] border border-[#CCFF00]/40">
                <Check className="w-3 h-3" />
                YOUR TEAM
              </span>
            ) : isClaimedByOther ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-400 border border-slate-700">
                <Lock className="w-3 h-3 text-slate-500" />
                TAKEN
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                AVAILABLE
              </span>
            )}
          </div>

          {/* Motto / Team ethos */}
          <p className="text-xs text-slate-400 italic mb-4 line-clamp-1">
            &ldquo;{franchise.motto}&rdquo;
          </p>

          {/* Home ground & star players */}
          <div className="space-y-1.5 mb-4 text-xs text-slate-400">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Home Ground:</span>
              <span className="text-slate-300 font-medium truncate max-w-[160px]">
                {franchise.homeGround}
              </span>
            </div>
            {franchise.starPlayers && franchise.starPlayers.length > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Key Icons:</span>
                <span className="text-slate-300 font-medium truncate max-w-[160px]">
                  {franchise.starPlayers.join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Purse and Squad stats */}
        {showPurse && (
          <div className="bg-[#0A0E15] rounded-xl p-3 border border-[#1E2838] mb-4">
            <div className="grid grid-cols-2 gap-2 text-center divide-x divide-[#1E2838]">
              <div>
                <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">
                  Remaining Purse
                </span>
                <span className="font-mono font-extrabold text-sm text-[#CCFF00]">
                  {formatCrores(franchise.purse)}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-mono text-slate-400 block mb-0.5">
                  Squad Filled
                </span>
                <span className="font-mono font-bold text-sm text-slate-200">
                  {franchise.slotsFilled} / {franchise.totalSlots}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Action Button */}
        {onSelect && (
          <Button
            size="sm"
            fullWidth
            disabled={isClaimedByOther && !claimedByCurrentUser}
            variant={isSelected || claimedByCurrentUser ? 'primary' : 'outline'}
            onClick={() => onSelect(franchise)}
          >
            {claimedByCurrentUser
              ? 'Selected as Your Team'
              : isSelected
              ? 'Confirm Selection'
              : isClaimedByOther
              ? `Claimed by ${franchise.claimedBy || 'Rival'}`
              : 'Claim Franchise'}
          </Button>
        )}
      </div>
    </div>
  );
}
