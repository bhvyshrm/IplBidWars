'use client';

import React from 'react';
import { Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { XCircle, ArrowRight, RotateCcw } from 'lucide-react';

interface UnsoldOverlayProps {
  player: Player;
  onNext: () => void;
  onDismiss: () => void;
  onReAuction: () => void;
}

export function UnsoldOverlay({
  player,
  onNext,
  onDismiss,
  onReAuction,
}: UnsoldOverlayProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in zoom-in-95 duration-200">
      <div className="w-full max-w-md bg-[#141821] border-2 border-[#FF5D68]/80 rounded-3xl p-6 sm:p-8 text-center shadow-[0_0_50px_rgba(255,93,104,0.3)] relative overflow-hidden">
        {/* Unsold Icon */}
        <div className="w-16 h-16 rounded-2xl bg-[#FF5D68]/20 border border-[#FF5D68]/40 p-0.5 mx-auto mb-4 flex items-center justify-center">
          <XCircle className="w-8 h-8 text-[#FF5D68]" />
        </div>

        {/* UNSOLD Tag */}
        <div className="inline-block px-4 py-1.5 rounded-full bg-[#FF5D68]/20 border border-[#FF5D68]/40 text-[#FF5D68] font-mono font-black text-sm tracking-widest uppercase mb-3">
          NO BIDS • UNSOLD
        </div>

        {/* Player Name */}
        <h2 className="text-2xl sm:text-3xl font-black text-[#F8FAFC] tracking-tight uppercase mb-1">
          {player.name}
        </h2>
        <p className="text-xs text-[#929BAA] mb-4">
          Base Price: <strong className="text-[#F8FAFC] font-mono">{formatCrores(player.basePrice)}</strong>
        </p>

        <p className="text-xs text-[#929BAA] mb-6 bg-[#090B10] p-3 rounded-xl border border-[#242D3D]">
          This player received no opening bids and moves to the unallocated reserve pool for the Accelerated Round.
        </p>

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          <Button fullWidth variant="primary" size="md" onClick={onNext} rightIcon={<ArrowRight className="w-4 h-4 text-[#090B10]" />}>
            Next Player on Block
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button fullWidth variant="outline" size="sm" onClick={onReAuction} leftIcon={<RotateCcw className="w-3.5 h-3.5 text-[#C7F36B]" />}>
              Re-Open Bid
            </Button>
            <Button fullWidth variant="secondary" size="sm" onClick={onDismiss}>
              Dismiss
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
