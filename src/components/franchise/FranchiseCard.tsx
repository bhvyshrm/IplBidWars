'use client';

import React from 'react';
import { Franchise } from '@/lib/types';
import { formatCrores, cn } from '@/lib/utils';
import { Check, Lock, MapPin, Shield } from 'lucide-react';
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
        'relative bg-[#141821] rounded-2xl border transition-all duration-200 overflow-hidden flex flex-col justify-between group',
        isSelected || claimedByCurrentUser
          ? 'border-[#C7F36B] shadow-[0_0_25px_rgba(199,243,107,0.25)] ring-1 ring-[#C7F36B]'
          : isClaimedByOther
          ? 'border-[#242D3D] opacity-60 bg-[#0F131A]'
          : 'border-[#242D3D] hover:border-[#323D52] hover:bg-[#1C2330]'
      )}
    >
      {/* Top Banner with Team Primary Color */}
      <div
        className="h-2 w-full transition-all"
        style={{
          background: `linear-gradient(90deg, ${franchise.primaryColor}, ${franchise.secondaryColor || '#090B10'})`,
        }}
      />

      <div className={cn('p-5 flex-1 flex flex-col justify-between', compact && 'p-3.5')}>
        <div>
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center font-black text-sm tracking-wider shadow-inner border border-white/20 shrink-0"
                style={{
                  backgroundColor: franchise.primaryColor,
                  color: franchise.textColor || '#FFFFFF',
                }}
              >
                {franchise.shortName}
              </div>
              <div className="min-w-0">
                <h3 className="font-extrabold text-[#F8FAFC] text-base leading-tight group-hover:text-[#C7F36B] transition-colors truncate">
                  {franchise.name}
                </h3>
                <div className="flex items-center gap-1.5 text-xs text-[#929BAA] mt-0.5">
                  <MapPin className="w-3 h-3 text-[#929BAA]" />
                  <span className="truncate">{franchise.city}</span>
                </div>
              </div>
            </div>

            {/* Status indicator badge */}
            {claimedByCurrentUser ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#C7F36B]/20 text-[#C7F36B] border border-[#C7F36B]/40 shrink-0">
                <Check className="w-3 h-3" />
                SELECTED
              </span>
            ) : isClaimedByOther ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#090B10] text-[#929BAA] border border-[#242D3D] shrink-0">
                <Lock className="w-3 h-3 text-[#929BAA]" />
                TAKEN
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                AVAILABLE
              </span>
            )}
          </div>

          {/* Motto / Team ethos */}
          <p className="text-xs text-[#929BAA] italic mb-4 line-clamp-1">
            &ldquo;{franchise.motto}&rdquo;
          </p>

          {/* Home ground & star players */}
          <div className="space-y-1.5 mb-4 text-xs text-[#929BAA]">
            <div className="flex items-center justify-between">
              <span>Home Ground:</span>
              <span className="text-[#F8FAFC] font-medium truncate max-w-[160px]">
                {franchise.homeGround}
              </span>
            </div>
            {franchise.starPlayers && franchise.starPlayers.length > 0 && (
              <div className="flex items-center justify-between">
                <span>Key Icons:</span>
                <span className="text-[#F8FAFC] font-medium truncate max-w-[160px]">
                  {franchise.starPlayers.join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Purse and Squad stats */}
        {showPurse && (
          <div className="bg-[#090B10] rounded-xl p-3 border border-[#242D3D] mb-4">
            <div className="grid grid-cols-2 gap-2 text-center divide-x divide-[#242D3D]">
              <div>
                <span className="text-[10px] uppercase font-mono text-[#929BAA] block mb-0.5">
                  Allocated Purse
                </span>
                <span className="font-mono font-extrabold text-sm text-[#C7F36B]">
                  {formatCrores(franchise.purse)}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-mono text-[#929BAA] block mb-0.5">
                  Target Squad
                </span>
                <span className="font-mono font-bold text-sm text-[#F8FAFC]">
                  {franchise.slotsFilled} / {franchise.totalSlots} Slots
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
            leftIcon={isSelected || claimedByCurrentUser ? <Check className="w-4 h-4 text-[#090B10]" /> : <Shield className="w-4 h-4" />}
            className="uppercase tracking-wider font-bold"
          >
            {claimedByCurrentUser || isSelected
              ? 'Selected Franchise'
              : isClaimedByOther
              ? `Claimed by ${franchise.claimedBy || 'Rival'}`
              : 'Select Franchise'}
          </Button>
        )}
      </div>
    </div>
  );
}
