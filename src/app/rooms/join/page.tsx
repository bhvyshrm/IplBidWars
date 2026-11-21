'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/Button';
import { KeyRound, ArrowRight, AlertCircle, Sparkles } from 'lucide-react';

export default function JoinRoomPage() {
  const router = useRouter();

  const [roomCode, setRoomCode] = useState('');
  const [username, setUsername] = useState('CricketStrategist');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanCode = roomCode.trim().toUpperCase();

    if (!cleanCode) {
      setError('Please enter a 6-character auction room code.');
      return;
    }

    if (!username.trim()) {
      setError('Please provide a manager display name.');
      return;
    }

    // Demo code validation
    if (cleanCode !== 'WARS26' && cleanCode !== 'DEMO10' && cleanCode !== 'IPL2026') {
      setError(`Room "${cleanCode}" not found or room is full. Try active demo code: WARS26`);
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      router.push(`/lobby/${cleanCode}`);
    }, 500);
  };

  const applyDemoCode = (code: string) => {
    setRoomCode(code);
    setError(null);
  };

  return (
    <div className="min-h-screen flex flex-col stadium-bg">
      <TopNavigation />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12">
        <div className="w-full max-w-md bg-[#101520] border border-[#1E2838] rounded-3xl p-6 sm:p-8 shadow-[0_0_50px_rgba(0,0,0,0.5)] relative overflow-hidden">
          {/* Subtle Glow */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-[#CCFF00]/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

          <div className="text-center mb-6 relative z-10">
            <div className="w-12 h-12 rounded-2xl bg-[#182313] border border-[#CCFF00]/40 flex items-center justify-center mx-auto mb-3 shadow-[0_0_15px_rgba(204,255,0,0.2)]">
              <KeyRound className="w-6 h-6 text-[#CCFF00]" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight">
              Join Auction Room
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Enter the unique 6-character room code provided by your host.
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-start gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleJoin} className="space-y-4 relative z-10">
            <div>
              <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                Room Invitation Code
              </label>
              <input
                type="text"
                maxLength={8}
                value={roomCode}
                onChange={(e) => {
                  setRoomCode(e.target.value.toUpperCase());
                  setError(null);
                }}
                placeholder="e.g. WARS26"
                className="w-full px-4 py-3 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-center text-lg font-mono font-bold tracking-widest text-[#CCFF00] uppercase placeholder-slate-600 focus:outline-none focus:border-[#CCFF00]"
              />
            </div>

            <div>
              <label className="text-xs font-mono uppercase text-slate-400 block mb-1.5">
                Manager Display Name
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Your username"
                className="w-full px-4 py-2.5 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#CCFF00]"
              />
            </div>

            {/* Quick Demo Code helper button */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => applyDemoCode('WARS26')}
                className="w-full py-2 px-3 rounded-xl bg-[#161D2B] border border-[#1E2838] hover:border-[#CCFF00]/40 text-xs text-slate-300 hover:text-white transition-colors flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Sparkles className="w-3.5 h-3.5 text-[#CCFF00]" />
                  <span>Click to test with active demo room:</span>
                </span>
                <span className="font-mono font-bold text-[#CCFF00]">WARS26</span>
              </button>
            </div>

            <Button
              fullWidth
              size="lg"
              variant="primary"
              type="submit"
              disabled={isSubmitting}
              rightIcon={<ArrowRight className="w-5 h-5 text-black" />}
            >
              {isSubmitting ? 'Connecting...' : 'Enter Auction Lobby'}
            </Button>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
}
