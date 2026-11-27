'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { LiveAuctionControlRoom } from '@/components/auction/LiveAuctionControlRoom';

export default function RoomAuctionPage() {
  const params = useParams();
  const roomId = (params?.roomId as string) || 'BID2026';

  return <LiveAuctionControlRoom initialRoomCode={roomId} mode="live" />;
}
