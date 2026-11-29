/**
 * IPL Bid Wars — Centralized Audio Manager
 * Handles background music, sound effects, volume control, fading, pooling,
 * localStorage persistence, and browser autoplay restrictions safely.
 */

export type SoundEffectKey =
  | 'button-click'
  | 'button-hover'
  | 'page-transition'
  | 'selection'
  | 'modal-open'
  | 'bid-placed'
  | 'higher-bid'
  | 'countdown-tick'
  | 'countdown-urgent'
  | 'player-intro'
  | 'player-sold'
  | 'player-unsold'
  | 'auction-start'
  | 'room-created'
  | 'room-joined'
  | 'error'
  | 'insufficient-purse'
  | 'set-completed'
  | 'victory';

export type MusicTrackKey = 'main-menu' | 'auction-bgm';

export interface AudioSettings {
  masterMuted: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number; // 0 to 1
  sfxVolume: number;   // 0 to 1
}

export const SOUND_PATHS: Record<SoundEffectKey, string> = {
  'button-click': '/sounds/ui/BUTTON_CLICK.wav',
  'button-hover': '/sounds/ui/BUTTON_HOVER.wav',
  'page-transition': '/sounds/ui/PAGE_TRANSITION.wav',
  'selection': '/sounds/ui/SELECTION.wav',
  'modal-open': '/sounds/ui/MODAL_OPEN.wav',
  'bid-placed': '/sounds/auction/BID_PLACED.wav',
  'higher-bid': '/sounds/auction/HIGHER_BID.wav',
  'countdown-tick': '/sounds/auction/COUNTDOWN_TICK.wav',
  'countdown-urgent': '/sounds/auction/COUNTDOWN_URGENT.wav',
  'player-intro': '/sounds/auction/PLAYER_INTRO.wav',
  'player-sold': '/sounds/auction/PLAYER_SOLD.wav',
  'player-unsold': '/sounds/auction/PLAYER_UNSOLD.wav',
  'auction-start': '/sounds/game/AUCTION_START.wav',
  'room-created': '/sounds/game/ROOM_CREATED.wav',
  'room-joined': '/sounds/game/ROOM_JOINED.wav',
  'error': '/sounds/game/ERROR.wav',
  'insufficient-purse': '/sounds/game/INSUFFICIENT_PURSE.wav',
  'set-completed': '/sounds/game/VICTORY.wav',
  'victory': '/sounds/game/VICTORY.wav',
};

export const MUSIC_PATHS: Record<MusicTrackKey, string> = {
  'main-menu': '/sounds/music/Ipl BidWars bgm.mp4',
  'auction-bgm': '/sounds/music/Ipl BidWars bgm.mp4',
};

const STORAGE_KEY = 'ipl_bidwars_audio_settings';

const DEFAULT_SETTINGS: AudioSettings = {
  masterMuted: false,
  musicEnabled: true,
  sfxEnabled: true,
  musicVolume: 0.35,
  sfxVolume: 0.65,
};

class AudioManager {
  private static instance: AudioManager | null = null;
  private settings: AudioSettings = DEFAULT_SETTINGS;
  private currentMusicAudio: HTMLAudioElement | null = null;
  private currentMusicKey: MusicTrackKey | null = null;
  private musicFadeInterval: NodeJS.Timeout | null = null;
  private isUnlocked: boolean = false;
  private sfxPool: Map<SoundEffectKey, HTMLAudioElement[]> = new Map();
  private maxPoolSize = 3;
  private lastHoverTime = 0;
  private activeCountdownAudio: HTMLAudioElement | null = null;
  private activeHighlightAudio: HTMLAudioElement | null = null;
  private lastHighlightKey: SoundEffectKey | null = null;
  private lastHighlightTime = 0;
  private listeners: Set<(settings: AudioSettings) => void> = new Set();

  private constructor() {
    if (typeof window !== 'undefined') {
      this.loadSettings();
      this.registerUnlockListeners();
    }
  }

  public static getInstance(): AudioManager {
    if (!AudioManager.instance) {
      AudioManager.instance = new AudioManager();
    }
    return AudioManager.instance;
  }

  // --- Persistence ---
  private loadSettings(): void {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        this.settings = {
          masterMuted: typeof parsed.masterMuted === 'boolean' ? parsed.masterMuted : DEFAULT_SETTINGS.masterMuted,
          musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
          sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
          musicVolume: typeof parsed.musicVolume === 'number' ? Math.max(0, Math.min(1, parsed.musicVolume)) : DEFAULT_SETTINGS.musicVolume,
          sfxVolume: typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : DEFAULT_SETTINGS.sfxVolume,
        };
      }
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Storage unavailable or disabled
    }
    this.notifyListeners();
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public updateSettings(updates: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...updates };
    this.saveSettings();

    // Apply immediate volume/mute update to background music
    if (this.currentMusicAudio) {
      const effectiveVol = this.getEffectiveMusicVolume();
      this.currentMusicAudio.volume = effectiveVol;
      if (effectiveVol === 0 || this.settings.masterMuted || !this.settings.musicEnabled) {
        this.currentMusicAudio.pause();
      } else if (this.isUnlocked && this.currentMusicAudio.paused) {
        this.currentMusicAudio.play().catch(() => {});
      }
    }
  }

  public subscribe(listener: (settings: AudioSettings) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    const s = this.getSettings();
    this.listeners.forEach((fn) => fn(s));
  }

  // --- Autoplay Restriction Handling ---
  private registerUnlockListeners(): void {
    const unlock = () => {
      if (this.isUnlocked) return;
      this.isUnlocked = true;

      // Resume suspended context or resume current music if waiting
      if (this.currentMusicAudio && this.currentMusicAudio.paused && !this.settings.masterMuted && this.settings.musicEnabled) {
        this.currentMusicAudio.play().catch(() => {});
      }

      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('click', unlock);
    };

    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    window.addEventListener('click', unlock, { once: true, passive: true });
  }

  public unlockAudio(): void {
    this.isUnlocked = true;
    if (this.currentMusicAudio && this.currentMusicAudio.paused && !this.settings.masterMuted && this.settings.musicEnabled) {
      this.currentMusicAudio.play().catch(() => {});
    }
  }

  // --- Volume Calculation ---
  private getEffectiveMusicVolume(): number {
    if (this.settings.masterMuted || !this.settings.musicEnabled) {
      return 0;
    }
    return Math.max(0, Math.min(1, this.settings.musicVolume));
  }

  private getEffectiveSfxVolume(): number {
    if (this.settings.masterMuted || !this.settings.sfxEnabled) {
      return 0;
    }
    return Math.max(0, Math.min(1, this.settings.sfxVolume));
  }

  // --- Background Music System ---
  public playMusic(track: MusicTrackKey): void {
    if (typeof window === 'undefined') return;

    // If already playing this track, don't restart it
    if (this.currentMusicKey === track && this.currentMusicAudio && !this.currentMusicAudio.paused) {
      return;
    }

    const src = MUSIC_PATHS[track];
    if (!src) return;

    // Clear any active fade interval
    if (this.musicFadeInterval) {
      clearInterval(this.musicFadeInterval);
      this.musicFadeInterval = null;
    }

    const oldAudio = this.currentMusicAudio;

    // Create new audio instance for the track
    const newAudio = new Audio(src);
    newAudio.loop = true;
    newAudio.preload = 'auto';

    const targetVolume = this.getEffectiveMusicVolume();
    newAudio.volume = 0; // start at 0 for fade-in

    this.currentMusicAudio = newAudio;
    this.currentMusicKey = track;

    // Fade out old track while fading in new track
    const stepDuration = 50; // ms
    const fadeSteps = 12;    // ~600ms transition
    let currentStep = 0;

    const startPlay = () => {
      if (targetVolume > 0 && this.isUnlocked) {
        newAudio.play().catch(() => {
          // Handled gracefully (e.g. user hasn't interacted yet)
        });
      }
    };

    startPlay();

    this.musicFadeInterval = setInterval(() => {
      currentStep++;
      const progress = currentStep / fadeSteps;

      if (oldAudio && !oldAudio.paused) {
        const oldTarget = oldAudio.volume - oldAudio.volume * 0.25;
        oldAudio.volume = Math.max(0, oldTarget);
      }

      newAudio.volume = Math.min(targetVolume, targetVolume * progress);

      if (currentStep >= fadeSteps) {
        if (this.musicFadeInterval) {
          clearInterval(this.musicFadeInterval);
          this.musicFadeInterval = null;
        }
        if (oldAudio) {
          oldAudio.pause();
          oldAudio.src = '';
          oldAudio.load();
        }
        newAudio.volume = targetVolume;
      }
    }, stepDuration);
  }

  public stopMusic(fadeDurationMs: number = 400): void {
    if (!this.currentMusicAudio) return;

    if (this.musicFadeInterval) {
      clearInterval(this.musicFadeInterval);
      this.musicFadeInterval = null;
    }

    const audioToStop = this.currentMusicAudio;
    this.currentMusicKey = null;
    this.currentMusicAudio = null;

    if (fadeDurationMs <= 0 || audioToStop.paused) {
      audioToStop.pause();
      audioToStop.src = '';
      return;
    }

    const initialVolume = audioToStop.volume;
    const steps = 8;
    const stepTime = fadeDurationMs / steps;
    let step = 0;

    const fadeOutInterval = setInterval(() => {
      step++;
      const factor = 1 - step / steps;
      audioToStop.volume = Math.max(0, initialVolume * factor);

      if (step >= steps) {
        clearInterval(fadeOutInterval);
        audioToStop.pause();
        audioToStop.src = '';
      }
    }, stepTime);
  }

  public getCurrentMusic(): MusicTrackKey | null {
    return this.currentMusicKey;
  }

  // --- Sound Effects System ---
  public playSound(key: SoundEffectKey, options?: { volumeMultiplier?: number }): void {
    if (typeof window === 'undefined') return;

    const baseEffectiveVolume = this.getEffectiveSfxVolume();
    if (baseEffectiveVolume <= 0) return;

    // Rate-limit button hover to prevent cacophony on mouse movements
    if (key === 'button-hover') {
      const now = Date.now();
      if (now - this.lastHoverTime < 90) return;
      this.lastHoverTime = now;
    }

    const src = SOUND_PATHS[key];
    if (!src) return;

    const multiplier = options?.volumeMultiplier ?? 1;
    const finalVolume = Math.max(0, Math.min(1, baseEffectiveVolume * multiplier));

    // Special handling for countdown sounds: stop existing countdown sound before playing next
    if (key === 'countdown-tick' || key === 'countdown-urgent') {
      this.stopCountdown();
      const audio = new Audio(src);
      audio.volume = finalVolume;
      this.activeCountdownAudio = audio;
      audio.onended = () => {
        if (this.activeCountdownAudio === audio) {
          this.activeCountdownAudio = null;
        }
      };
      audio.play().catch(() => {});
      return;
    }

    // Prevent simultaneous overlapping highlight / fanfare sounds
    const isHighlightSound =
      key === 'player-intro' ||
      key === 'player-sold' ||
      key === 'player-unsold' ||
      key === 'set-completed' ||
      key === 'victory';

    if (isHighlightSound) {
      const now = Date.now();
      if (this.lastHighlightKey === key && now - this.lastHighlightTime < 350) {
        return;
      }
      this.lastHighlightKey = key;
      this.lastHighlightTime = now;
      this.stopCountdown();
      if (this.activeHighlightAudio) {
        try {
          this.activeHighlightAudio.pause();
          this.activeHighlightAudio.currentTime = 0;
        } catch {
          // ignore
        }
        this.activeHighlightAudio = null;
      }
    }

    // Pooled audio instance retrieval
    let audio: HTMLAudioElement | null = null;
    let pool = this.sfxPool.get(key);
    if (!pool) {
      pool = [];
      this.sfxPool.set(key, pool);
    }

    // Find available instance in pool
    for (const a of pool) {
      if (a.paused || a.ended) {
        audio = a;
        break;
      }
    }

    if (!audio) {
      if (pool.length < this.maxPoolSize) {
        audio = new Audio(src);
        audio.preload = 'auto';
        pool.push(audio);
      } else {
        // Recycle the first one
        audio = pool[0];
      }
    }

    try {
      audio.currentTime = 0;
      audio.volume = finalVolume;
      if (isHighlightSound) {
        this.activeHighlightAudio = audio;
        audio.onended = () => {
          if (this.activeHighlightAudio === audio) {
            this.activeHighlightAudio = null;
          }
        };
      }
      audio.play().catch(() => {
        // Handle playback cancellation or autoplay constraints
      });
    } catch {
      // Graceful error handling
    }
  }

  /**
   * Immediately stops any ongoing countdown sounds (tick or urgent).
   * Critical when timer expires, pauses, or transitions to sold/unsold.
   */
  public stopCountdown(): void {
    if (this.activeCountdownAudio) {
      try {
        this.activeCountdownAudio.pause();
        this.activeCountdownAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeCountdownAudio = null;
    }
  }

  // --- Preloading Frequently Used Sounds ---
  public preloadFrequentlyUsedSounds(): void {
    if (typeof window === 'undefined') return;
    const preloadKeys: SoundEffectKey[] = [
      'button-click',
      'button-hover',
      'selection',
      'modal-open',
      'bid-placed',
      'higher-bid',
      'countdown-tick',
      'countdown-urgent',
    ];

    preloadKeys.forEach((key) => {
      const src = SOUND_PATHS[key];
      if (src && !this.sfxPool.has(key)) {
        const audio = new Audio(src);
        audio.preload = 'auto';
        this.sfxPool.set(key, [audio]);
      }
    });
  }
}

export const audioManager = AudioManager.getInstance();
