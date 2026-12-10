'use client';

import React from 'react';
import { Volume2, VolumeX, Sliders } from 'lucide-react';
import { useAudio } from '@/context/AudioContext';

interface AudioControlPillProps {
  className?: string;
  compact?: boolean;
  hideSettingsButton?: boolean;
}

export function AudioControlPill({
  className = '',
  compact = false,
  hideSettingsButton = false,
}: AudioControlPillProps) {
  const { settings, toggleMute, setIsSettingsOpen, playSound, unlockAudio } = useAudio();

  const isMuted = settings.masterMuted || (!settings.musicEnabled && !settings.sfxEnabled);

  const handleSpeakerClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    unlockAudio();
    toggleMute();
    if (isMuted) {
      setTimeout(() => playSound('button-click'), 50);
    }
  };

  const handleOpenSettings = (e: React.MouseEvent) => {
    e.stopPropagation();
    unlockAudio();
    playSound('modal-open');
    setIsSettingsOpen(true);
  };

  if (compact) {
    return (
      <div className={`flex items-center gap-1.5 ${className}`}>
        <button
          type="button"
          onClick={handleSpeakerClick}
          className="w-8 h-8 rounded-xl bg-[#071B35] border border-white/20 flex items-center justify-center text-white/70 hover:text-white hover:border-[#B8F34A] transition-colors cursor-pointer group"
          title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
          aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {isMuted ? (
            <VolumeX className="w-4 h-4 text-[#FF5D68]" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#B8F34A] group-hover:scale-110 transition-transform" />
          )}
        </button>
        {!hideSettingsButton && (
          <button
            type="button"
            onClick={handleOpenSettings}
            className="w-8 h-8 rounded-xl bg-[#071B35] border border-white/20 flex items-center justify-center text-white/60 hover:text-white hover:border-[#35C5E8] transition-colors cursor-pointer"
            title="Audio Settings"
            aria-label="Audio Settings"
          >
            <Sliders className="w-3.5 h-3.5 text-[#35C5E8]" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1 p-1 rounded-2xl bg-[#071B35]/90 border border-white/15 backdrop-blur-md shadow-lg ${className}`}
    >
      <button
        type="button"
        onClick={handleSpeakerClick}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-game font-bold transition-all cursor-pointer hover:bg-white/10"
        title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
      >
        {isMuted ? (
          <>
            <VolumeX className="w-3.5 h-3.5 text-[#FF5D68]" />
            <span className="text-[10px] text-[#FF5D68] uppercase font-mono">MUTED</span>
          </>
        ) : (
          <>
            <Volume2 className="w-3.5 h-3.5 text-[#B8F34A]" />
            <span className="text-[10px] text-[#B8F34A] uppercase font-mono">
              {Math.round(settings.musicVolume * 100)}%
            </span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={handleOpenSettings}
        className="w-7 h-7 rounded-xl bg-[#101C32] border border-white/15 flex items-center justify-center text-white/60 hover:text-white hover:border-[#35C5E8] transition-colors cursor-pointer"
        title="Audio Settings"
      >
        <Sliders className="w-3 h-3 text-[#35C5E8]" />
      </button>
    </div>
  );
}
