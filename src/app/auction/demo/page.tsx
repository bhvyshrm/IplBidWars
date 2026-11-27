'use client';

import React from 'react';
import { LiveAuctionControlRoom } from '@/components/auction/LiveAuctionControlRoom';

export default function DemoAuctionPage() {
  return <LiveAuctionControlRoom initialRoomCode="BID2026" mode="demo" />;
}
