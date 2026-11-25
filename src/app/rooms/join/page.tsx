'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function JoinRoomRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/rooms?tab=join');
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center stadium-bg text-[#F8FAFC]">
      <p className="text-xs font-mono text-[#929BAA] animate-pulse">Loading Room Setup...</p>
    </div>
  );
}
