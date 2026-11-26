'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

export default function DedicatedFranchisePage() {
  const params = useParams();
  const router = useRouter();
  const roomId = ((params?.roomId as string) || '').toUpperCase();

  useEffect(() => {
    if (roomId) {
      router.replace(`/lobby/${roomId}?tab=franchises`);
    } else {
      router.replace('/rooms');
    }
  }, [roomId, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#101C32] text-white">
      <div className="flex flex-col items-center gap-3">
        <RefreshCw className="w-8 h-8 text-[#35C5E8] animate-spin" />
        <span className="font-game text-sm uppercase tracking-wider text-white/80">
          OPENING LIVE FRANCHISE SELECTION...
        </span>
      </div>
    </div>
  );
}
