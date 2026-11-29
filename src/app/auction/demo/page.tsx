'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { LiveAuctionControlRoom } from '@/components/auction/LiveAuctionControlRoom';

function DemoAuctionContent() {
  const searchParams = useSearchParams();
  const initialSetCode = searchParams?.get('set')?.toUpperCase() || undefined;

  return (
    <LiveAuctionControlRoom
      initialRoomCode="BID2026"
      mode="demo"
      initialSetCode={initialSetCode}
    />
  );
}

export default function DemoAuctionPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#081529]" />}>
      <DemoAuctionContent />
    </Suspense>
  );
}
