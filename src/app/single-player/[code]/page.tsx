'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { LiveAuctionControlRoom } from '@/components/auction/LiveAuctionControlRoom';

export default function SinglePlayerAuctionPage() {
  const params = useParams();
  const code = ((params?.code as string) || '').toUpperCase().replace(/^#/, '');

  return <LiveAuctionControlRoom initialRoomCode={code} mode="single-player" />;
}
