'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';
import { usePathname } from 'next/navigation';
import {
  audioManager,
  AudioSettings,
  SoundEffectKey,
  MusicTrackKey,
} from '@/lib/audio-manager';

interface AudioContextValue {
  settings: AudioSettings;
  updateSettings: (updates: Partial<AudioSettings>) => void;
  playSound: (key: SoundEffectKey, options?: { volumeMultiplier?: number }) => void;
  playMusic: (track: MusicTrackKey) => void;
  stopMusic: (fadeDurationMs?: number) => void;
  stopCountdown: () => void;
  startCrowdAmbience: () => void;
  stopCrowdAmbience: () => void;
  playBroadcastCountdownTick: (remaining: number) => void;
  playCountdownTickForSecond: (remainingSeconds: number, lotKey?: string) => void;
  resetCountdownDedupe: () => void;
  playOpeningAnnouncement: () => void;
  toggleMute: () => void;
  unlockAudio: () => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
}

const AudioContext = createContext<AudioContextValue | null>(null);

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AudioSettings>(() =>
    audioManager.getSettings()
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const pathname = usePathname();
  const prevPathnameRef = useRef<string | null>(null);
  const isFirstRender = useRef(true);

  // Sync settings from AudioManager
  useEffect(() => {
    setSettings(audioManager.getSettings());
    const unsubscribe = audioManager.subscribe((newSettings) => {
      setSettings(newSettings);
    });
    audioManager.preloadFrequentlyUsedSounds();
    return () => unsubscribe();
  }, []);

  // Update Settings
  const updateSettings = useCallback((updates: Partial<AudioSettings>) => {
    audioManager.updateSettings(updates);
  }, []);

  // Toggle Master Mute
  const toggleMute = useCallback(() => {
    audioManager.updateSettings({ masterMuted: !settings.masterMuted });
  }, [settings.masterMuted]);

  // Play Sound Effect
  const playSound = useCallback(
    (key: SoundEffectKey, options?: { volumeMultiplier?: number }) => {
      audioManager.playSound(key, options);
    },
    []
  );

  // Play Music Track
  const playMusic = useCallback((track: MusicTrackKey) => {
    audioManager.playMusic(track);
  }, []);

  // Stop Music
  const stopMusic = useCallback((fadeDurationMs?: number) => {
    audioManager.stopMusic(fadeDurationMs);
  }, []);

  // Stop Countdown
  const stopCountdown = useCallback(() => {
    audioManager.stopCountdown();
  }, []);

  const startCrowdAmbience = useCallback(() => {
    audioManager.startCrowdAmbience();
  }, []);

  const stopCrowdAmbience = useCallback(() => {
    audioManager.stopCrowdAmbience();
  }, []);

  const playBroadcastCountdownTick = useCallback((remaining: number) => {
    audioManager.playBroadcastCountdownTick(remaining);
  }, []);

  const playCountdownTickForSecond = useCallback(
    (remainingSeconds: number, lotKey?: string) => {
      audioManager.playCountdownTickForSecond(remainingSeconds, lotKey);
    },
    []
  );

  const resetCountdownDedupe = useCallback(() => {
    audioManager.resetCountdownDedupe();
  }, []);

  const playOpeningAnnouncement = useCallback(() => {
    audioManager.playOpeningAnnouncement();
  }, []);

  // Unlock Audio
  const unlockAudio = useCallback(() => {
    audioManager.unlockAudio();
  }, []);

  // Manage Background Music & Transitions across Routes
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      prevPathnameRef.current = pathname;
      // Initialize music based on starting route
      const isAuctionRoute =
        pathname.startsWith('/auction') || /^\/single-player\/[^/]+/.test(pathname);
      if (isAuctionRoute) {
        audioManager.playMusic('auction-bgm');
      } else {
        audioManager.playMusic('main-menu');
      }
      return;
    }

    // Route transition occurred
    if (prevPathnameRef.current && prevPathnameRef.current !== pathname) {
      audioManager.playSound('page-transition', { volumeMultiplier: 0.6 });

      const isAuctionRoute =
        pathname.startsWith('/auction') || /^\/single-player\/[^/]+/.test(pathname);
      if (isAuctionRoute) {
        // Entering auction arena -> switch to auction BGM
        audioManager.playMusic('auction-bgm');
      } else {
        // Main menu or setup sections -> switch to main menu BGM
        audioManager.playMusic('main-menu');
      }
    }

    prevPathnameRef.current = pathname;
  }, [pathname]);

  return (
    <AudioContext.Provider
      value={{
        settings,
        updateSettings,
        playSound,
        playMusic,
        stopMusic,
        stopCountdown,
        startCrowdAmbience,
        stopCrowdAmbience,
        playBroadcastCountdownTick,
        playCountdownTickForSecond,
        resetCountdownDedupe,
        playOpeningAnnouncement,
        toggleMute,
        unlockAudio,
        isSettingsOpen,
        setIsSettingsOpen,
      }}
    >
      {children}
    </AudioContext.Provider>
  );
}

export function useAudio(): AudioContextValue {
  const context = useContext(AudioContext);
  if (!context) {
    throw new Error('useAudio must be used within an AudioProvider');
  }
  return context;
}
