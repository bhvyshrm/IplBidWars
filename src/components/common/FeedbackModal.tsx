'use client';

import React, { useEffect, useState } from 'react';
import { MessageSquarePlus, X, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import type { FeedbackCategory } from '@/db/schema';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRoomCode?: string | null;
  defaultGameMode?: 'multiplayer' | 'single_player' | 'demo' | null;
}

const CATEGORIES: { id: FeedbackCategory; label: string }[] = [
  { id: 'gameplay_bug', label: 'Gameplay Bug' },
  { id: 'auction_error', label: 'Auction Error' },
  { id: 'ui_problem', label: 'UI Problem' },
  { id: 'ai_behaviour', label: 'AI Behaviour Issue' },
  { id: 'suggestion', label: 'Suggestion' },
  { id: 'general', label: 'General Feedback' },
];

export function FeedbackModal({
  isOpen,
  onClose,
  defaultRoomCode,
  defaultGameMode,
}: FeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>('general');
  const [description, setDescription] = useState('');
  const [roomCode, setRoomCode] = useState(defaultRoomCode ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRoomCode(defaultRoomCode ?? '');
    setErrorMsg(null);
    setSubmittedId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, defaultRoomCode, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 6) {
      setErrorMsg('Please describe your issue or suggestion in at least 6 characters.');
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          description: description.trim(),
          roomCode: roomCode.trim() || undefined,
          gameMode: defaultGameMode ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit feedback.');
        return;
      }
      setSubmittedId(data.feedbackId);
      setDescription('');
    } catch {
      setErrorMsg('Network error submitting feedback. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Send Feedback"
    >
      <div
        className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-md game-card-elevated border-2 border-[#35C5E8]/60 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 bg-[#071B35] border-b border-white/15">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-4 h-4 text-[#35C5E8]" />
            <span className="font-game font-black text-xs uppercase tracking-wider text-white">
              REPORT ISSUE OR FEEDBACK
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-[#101C32] border border-white/20 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close feedback modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 text-left">
          {submittedId ? (
            <div className="space-y-3 text-center py-3">
              <div className="w-11 h-11 rounded-2xl bg-[#B8F34A]/20 border border-[#B8F34A]/50 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6 text-[#B8F34A]" />
              </div>
              <h3 className="font-game font-black text-base text-white uppercase">
                Feedback Recorded!
              </h3>
              <p className="text-xs text-white/75 leading-relaxed">
                Thank you for helping improve IPL Bid Wars. Reference ID:{' '}
                <code className="font-mono text-[#35C5E8]">{submittedId.slice(0, 8)}</code>
              </p>
              <button
                type="button"
                onClick={onClose}
                className="arcade-btn arcade-btn-green px-5 py-2 text-xs"
              >
                DONE
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block font-game font-bold text-[10px] uppercase text-white/65 mb-1">
                  Category
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-game font-bold text-left border cursor-pointer transition-colors ${
                        category === c.id
                          ? 'bg-[#35C5E8]/20 border-[#35C5E8] text-white'
                          : 'bg-[#101C32] border-white/15 text-white/70 hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="feedback-desc"
                  className="block font-game font-bold text-[10px] uppercase text-white/65 mb-1"
                >
                  Description
                </label>
                <textarea
                  id="feedback-desc"
                  rows={4}
                  maxLength={1500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what happened, what player/AI behaved unexpectedly, or your suggestion..."
                  className="w-full rounded-xl bg-[#071B35] border border-white/20 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#35C5E8]"
                />
              </div>

              <div>
                <label
                  htmlFor="feedback-room-code"
                  className="block font-game font-bold text-[10px] uppercase text-white/65 mb-1"
                >
                  Session / Room Code (Optional)
                </label>
                <input
                  id="feedback-room-code"
                  type="text"
                  maxLength={12}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="e.g. AB12CD"
                  className="w-full rounded-xl bg-[#071B35] border border-white/20 px-3 py-2 text-xs font-numbers uppercase text-white placeholder:text-white/35"
                />
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl bg-[#FF5D68]/15 border border-[#FF5D68]/45 px-3 py-2 text-[11px] text-[#FFB2B8]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="arcade-btn arcade-btn-blue w-full py-2.5 text-xs font-black flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>SUBMITTING...</span>
                  </>
                ) : (
                  <span>SUBMIT FEEDBACK</span>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
