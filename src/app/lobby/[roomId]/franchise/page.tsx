'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { FranchiseCard } from '@/components/franchise/FranchiseCard';
import { INITIAL_FRANCHISES } from '@/lib/mock-data';
import { Franchise } from '@/lib/types';
import { ArrowLeft, Check } from 'lucide-react';
import { useAudio } from '@/context/AudioContext';

export default function DedicatedFranchisePage() {
  const params = useParams();
  const roomId = (params?.roomId as string) || 'WARS26';
  const { playSound } = useAudio();

  const [franchises, setFranchises] = useState<Franchise[]>(INITIAL_FRANCHISES);
  const [selectedFranchiseId, setSelectedFranchiseId] = useState<string>('blr-titans');

  const handleSelectFranchise = (franchise: Franchise) => {
    if (franchise.claimedBy && franchise.claimedBy !== 'AuctioneerPro (You)') {
      playSound('error');
      return;
    }
    playSound('selection');
    setSelectedFranchiseId(franchise.id);
    setFranchises((prev) =>
      prev.map((f) => {
        if (f.id === franchise.id) {
          return { ...f, claimedBy: 'AuctioneerPro (You)' };
        }
        if (f.claimedBy === 'AuctioneerPro (You)') {
          return { ...f, claimedBy: undefined };
        }
        return f;
      })
    );
  };

  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Back Link & Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <Link
              href={`/lobby/${roomId}`}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-[#CCFF00] mb-2 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Waiting Lobby</span>
            </Link>
            <h1 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
              Franchise Selection Arena
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Claim an available team for room <strong className="text-white font-mono">{roomId}</strong>. Each franchise has unique home stadiums and brand identities.
            </p>
          </div>

          <Link href={`/lobby/${roomId}`}>
            <Button size="md" variant="primary" leftIcon={<Check className="w-4 h-4 text-black" />}>
              Confirm & Return to Lobby
            </Button>
          </Link>
        </div>

        {/* Franchises Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {franchises.map((f) => {
            const isClaimedByOther = !!f.claimedBy && f.claimedBy !== 'AuctioneerPro (You)';
            const claimedByCurrentUser = f.claimedBy === 'AuctioneerPro (You)';
            const isSelected = f.id === selectedFranchiseId;

            return (
              <FranchiseCard
                key={f.id}
                franchise={f}
                isSelected={isSelected}
                isClaimedByOther={isClaimedByOther}
                claimedByCurrentUser={claimedByCurrentUser}
                onSelect={handleSelectFranchise}
              />
            );
          })}
        </div>
      </main>

      <Footer />
    </div>
  );
}
