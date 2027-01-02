'use client';

import React, { useEffect } from 'react';
import {
  X,
  Volume2,
  VolumeX,
  Music,
  Zap,
  Sliders,
  Check,
  RotateCcw,
} from 'lucide-react';
import { useAudio } from '@/context/AudioContext';

export function AudioSettingsModal() {
  const {
    settings,
    updateSettings,
    playSound,
    unlockAudio,
    isSettingsOpen,
    setIsSettingsOpen,
    toggleMute,
  } = useAudio();

  useEffect(() => {
    if (!isSettingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSound('button-click');
        setIsSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSettingsOpen, playSound, setIsSettingsOpen]);

  if (!isSettingsOpen) return null;

  const handleClose = () => {
    playSound('button-click');
    setIsSettingsOpen(false);
  };

  const handleTestSfx = () => {
    unlockAudio();
    playSound('gavel-slam');
  };

  const handleResetDefaults = () => {
    playSound('button-click');
    updateSettings({
      masterMuted: false,
      musicEnabled: true,
      sfxEnabled: true,
      musicVolume: 0.35,
      sfxVolume: 0.65,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 animate-in fade-in duration-200 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Audio Settings"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#050E1D]/85 backdrop-blur-md"
        onClick={handleClose}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-md game-card-elevated p-6 z-10 text-left border-2 border-[#38BDF8]/45 shadow-[0_20px_70px_rgba(0,0,0,0.85)]">
        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close Audio Settings"
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/[0.04] border border-white/15 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.1] hover:border-white/25 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2 mb-1">
          <Sliders className="w-4 h-4 text-[#B8F34A]" />
          <span className="font-game text-xs font-black tracking-widest text-[#B8F34A] uppercase">
            ARCADE SOUND CONTROLS
          </span>
        </div>
        <h3 className="font-display text-3xl sm:text-4xl text-white tracking-wide uppercase leading-none mb-1">
          AUDIO SETTINGS
        </h3>
        <p className="text-xs text-[#35C5E8] font-medium mb-5">
          Tune your stadium music and sound effect preferences.
        </p>

        {/* Master Mute Quick Button */}
        <div className="bg-[#071B35] border border-white/15 rounded-2xl p-3.5 mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                settings.masterMuted
                  ? 'bg-[#FF5D68]/20 border-[#FF5D68]/40 text-[#FF5D68]'
                  : 'bg-[#B8F34A]/20 border-[#B8F34A]/40 text-[#B8F34A]'
              }`}
            >
              {settings.masterMuted ? (
                <VolumeX className="w-5 h-5" />
              ) : (
                <Volume2 className="w-5 h-5" />
              )}
            </div>
            <div>
              <h4 className="font-game font-black text-xs text-white uppercase tracking-wider">
                MASTER AUDIO
              </h4>
              <p className="text-[11px] text-white/60">
                {settings.masterMuted
                  ? 'All game sounds are muted'
                  : 'Sound is currently active'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              toggleMute();
              if (settings.masterMuted) {
                // Was muted, now unmuted
                setTimeout(() => playSound('button-click'), 50);
              }
            }}
            className={`arcade-btn px-3 py-1.5 text-xs font-black uppercase ${
              settings.masterMuted
                ? 'arcade-btn-green'
                : 'arcade-btn-dark border-[#FF5D68]/40 text-[#FF5D68] hover:border-[#FF5D68]'
            }`}
          >
            {settings.masterMuted ? 'UNMUTE ALL' : 'MUTE ALL'}
          </button>
        </div>

        {/* Section 1: Background Music */}
        <div className="bg-[#071B35]/80 border border-white/10 rounded-2xl p-4 mb-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Music className="w-4 h-4 text-[#FFC94A]" />
              <span className="font-game font-black text-xs text-white uppercase tracking-wider">
                BACKGROUND MUSIC
              </span>
            </div>
            {/* Music Toggle */}
            <button
              onClick={() => {
                playSound('button-click');
                updateSettings({ musicEnabled: !settings.musicEnabled });
              }}
              className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer p-0.5 border ${
                settings.musicEnabled && !settings.masterMuted
                  ? 'bg-[#B8F34A] border-[#90DF1E]'
                  : 'bg-white/10 border-white/20'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full transition-transform bg-[#071B35] shadow-sm flex items-center justify-center ${
                  settings.musicEnabled && !settings.masterMuted
                    ? 'translate-x-6'
                    : 'translate-x-0.5'
                }`}
              >
                {settings.musicEnabled && !settings.masterMuted && (
                  <Check className="w-2.5 h-2.5 text-[#B8F34A] stroke-[3]" />
                )}
              </div>
            </button>
          </div>

          {/* Music Volume Slider */}
          <div>
            <div className="flex justify-between items-center text-[10px] font-game uppercase text-white/60 mb-1">
              <span>VOLUME LEVEL</span>
              <span className="font-numbers font-black text-[#FFC94A]">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.musicVolume}
              disabled={!settings.musicEnabled || settings.masterMuted}
              onChange={(e) => {
                updateSettings({ musicVolume: parseFloat(e.target.value) });
              }}
              className="w-full accent-[#FFC94A] bg-white/15 h-2 rounded-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        {/* Section 2: Sound Effects */}
        <div className="bg-[#071B35]/80 border border-white/10 rounded-2xl p-4 mb-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#35C5E8]" />
              <span className="font-game font-black text-xs text-white uppercase tracking-wider">
                SOUND EFFECTS
              </span>
            </div>
            {/* SFX Toggle */}
            <button
              onClick={() => {
                playSound('button-click');
                updateSettings({ sfxEnabled: !settings.sfxEnabled });
              }}
              className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer p-0.5 border ${
                settings.sfxEnabled && !settings.masterMuted
                  ? 'bg-[#35C5E8] border-[#15A2C5]'
                  : 'bg-white/10 border-white/20'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full transition-transform bg-[#071B35] shadow-sm flex items-center justify-center ${
                  settings.sfxEnabled && !settings.masterMuted
                    ? 'translate-x-6'
                    : 'translate-x-0.5'
                }`}
              >
                {settings.sfxEnabled && !settings.masterMuted && (
                  <Check className="w-2.5 h-2.5 text-[#35C5E8] stroke-[3]" />
                )}
              </div>
            </button>
          </div>

          {/* SFX Volume Slider */}
          <div>
            <div className="flex justify-between items-center text-[10px] font-game uppercase text-white/60 mb-1">
              <span>VOLUME LEVEL</span>
              <span className="font-numbers font-black text-[#35C5E8]">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.sfxVolume}
              disabled={!settings.sfxEnabled || settings.masterMuted}
              onChange={(e) => {
                updateSettings({ sfxVolume: parseFloat(e.target.value) });
              }}
              className="w-full accent-[#35C5E8] bg-white/15 h-2 rounded-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            />
          </div>

          {/* Test Sound button */}
          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled={!settings.sfxEnabled || settings.masterMuted}
              onClick={handleTestSfx}
              className="arcade-btn arcade-btn-dark px-3 py-1 text-[11px] flex items-center gap-1.5 disabled:opacity-40"
            >
              <Zap className="w-3 h-3 text-[#35C5E8]" />
              <span>Test SFX</span>
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-white/15">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="stadium-btn-tier3 gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="stadium-btn-tier1 !min-h-[40px] px-5 py-2 text-xs"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
}
