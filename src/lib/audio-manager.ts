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
  | 'mega-bid'
  | 'outbid-alert'
  | 'lot-pass'
  | 'gavel-slam'
  | 'pause-chime'
  | 'resume-chime'
  | 'ready-check'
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
  'mega-bid': '/sounds/auction/MEGA_BID.wav',
  'outbid-alert': '/sounds/auction/OUTBID_ALERT.wav',
  'lot-pass': '/sounds/auction/LOT_PASS.wav',
  'gavel-slam': '/sounds/auction/GAVEL_SLAM.wav',
  'pause-chime': '/sounds/auction/PAUSE_CHIME.wav',
  'resume-chime': '/sounds/auction/RESUME_CHIME.wav',
  'ready-check': '/sounds/game/READY_CHECK.wav',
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

const DEFAULT_SFX_GAIN: Partial<Record<SoundEffectKey, number>> = {
  'button-hover': 0.45,
  'button-click': 0.72,
  'page-transition': 0.55,
  'lot-pass': 0.65,
  'pause-chime': 0.78,
  'resume-chime': 0.78,
  'ready-check': 0.85,
  'outbid-alert': 0.95,
  'mega-bid': 0.96,
  'gavel-slam': 1.0,
};

const SFX_COOLDOWN_MS: Partial<Record<SoundEffectKey, number>> = {
  'button-hover': 90,
  'button-click': 45,
  'bid-placed': 110,
  'higher-bid': 110,
  'mega-bid': 450,
  'outbid-alert': 320,
  'lot-pass': 200,
  'gavel-slam': 450,
  'pause-chime': 350,
  'resume-chime': 350,
  'ready-check': 250,
  'room-joined': 400,
  'player-intro': 350,
  'player-sold': 400,
  'player-unsold': 400,
  'set-completed': 600,
  'victory': 600,
};

const DUCK_TRIGGER_SOUNDS = new Set<SoundEffectKey>([
  'player-sold',
  'gavel-slam',
  'mega-bid',
  'auction-start',
  'victory',
  'set-completed',
]);

class AudioManager {
  private static instance: AudioManager | null = null;
  private settings: AudioSettings = DEFAULT_SETTINGS;
  private currentMusicAudio: HTMLAudioElement | null = null;
  private currentMusicKey: MusicTrackKey | null = null;
  private musicFadeInterval: NodeJS.Timeout | null = null;
  private duckTimeout: NodeJS.Timeout | null = null;
  private duckRampInterval: NodeJS.Timeout | null = null;
  private duckFactor: number = 1;
  private isUnlocked: boolean = false;
  private sfxPool: Map<SoundEffectKey, HTMLAudioElement[]> = new Map();
  private maxPoolSize = 3;
  private lastPlayedByKey: Map<SoundEffectKey, number> = new Map();
  private lastCountdownKey: string | null = null;
  private activeCountdownAudio: HTMLAudioElement | null = null;
  private activeHighlightAudio: HTMLAudioElement | null = null;
  private lastHighlightKey: SoundEffectKey | null = null;
  private lastHighlightTime = 0;
  private webAudioCtx: AudioContext | null = null;
  private crowdNodes: {
    source: AudioBufferSourceNode;
    gain: GainNode;
    lfo: OscillatorNode;
  } | null = null;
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
      const effectiveVol = this.getEffectiveMusicVolume() * this.duckFactor;
      this.currentMusicAudio.volume = Math.max(0, Math.min(1, effectiveVol));
      if (effectiveVol === 0 || this.settings.masterMuted || !this.settings.musicEnabled) {
        this.currentMusicAudio.pause();
      } else if (this.isUnlocked && this.currentMusicAudio.paused) {
        this.currentMusicAudio.play().catch(() => {});
      }
    }

    if (this.settings.masterMuted || !this.settings.sfxEnabled) {
      this.stopCountdown();
      this.stopCrowdAmbience();
    } else if (this.crowdNodes && this.webAudioCtx) {
      const target = this.getEffectiveSfxVolume() * 0.14;
      this.crowdNodes.gain.gain.setTargetAtTime(
        target,
        this.webAudioCtx.currentTime,
        0.08
      );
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

      // Resume suspended Web Audio context or music on first user gesture (iOS/Android/Desktop)
      if (this.webAudioCtx && this.webAudioCtx.state === 'suspended') {
        this.webAudioCtx.resume().catch(() => {});
      }
      if (this.currentMusicAudio && this.currentMusicAudio.paused && !this.settings.masterMuted && this.settings.musicEnabled) {
        this.currentMusicAudio.play().catch(() => {});
      }

      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('click', unlock);
    };

    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('touchstart', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    window.addEventListener('click', unlock, { once: true, passive: true });
  }

  public unlockAudio(): void {
    this.isUnlocked = true;
    if (this.webAudioCtx && this.webAudioCtx.state === 'suspended') {
      this.webAudioCtx.resume().catch(() => {});
    }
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
    this.clearDuckTimers();
    this.duckFactor = 1;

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

  private clearDuckTimers(): void {
    if (this.duckTimeout) {
      clearTimeout(this.duckTimeout);
      this.duckTimeout = null;
    }
    if (this.duckRampInterval) {
      clearInterval(this.duckRampInterval);
      this.duckRampInterval = null;
    }
  }

  private rampDuckFactor(targetFactor: number, durationMs: number): void {
    if (this.duckRampInterval) {
      clearInterval(this.duckRampInterval);
      this.duckRampInterval = null;
    }
    const startFactor = this.duckFactor;
    const steps = Math.max(1, Math.round(durationMs / 35));
    let step = 0;

    this.duckRampInterval = setInterval(() => {
      step++;
      const t = Math.min(1, step / steps);
      this.duckFactor = startFactor + (targetFactor - startFactor) * t;
      if (this.currentMusicAudio && !this.currentMusicAudio.paused) {
        this.currentMusicAudio.volume = Math.max(
          0,
          Math.min(1, this.getEffectiveMusicVolume() * this.duckFactor)
        );
      }
      if (step >= steps && this.duckRampInterval) {
        clearInterval(this.duckRampInterval);
        this.duckRampInterval = null;
      }
    }, 35);
  }

  /**
   * Smoothly ducks background music to ~40% during major auction stingers
   * and eases it back to the user's configured music volume.
   */
  public duckMusic(targetFactor: number = 0.4, holdMs: number = 1200): void {
    if (!this.currentMusicAudio || this.currentMusicAudio.paused) return;
    if (this.getEffectiveMusicVolume() <= 0) return;

    if (this.duckTimeout) {
      clearTimeout(this.duckTimeout);
      this.duckTimeout = null;
    }
    this.rampDuckFactor(Math.max(0.15, Math.min(1, targetFactor)), 140);
    this.duckTimeout = setTimeout(() => {
      this.duckTimeout = null;
      this.rampDuckFactor(1, 450);
    }, holdMs);
  }

  public resetCountdownDedupe(): void {
    this.lastCountdownKey = null;
  }

  /**
   * Guarantees COUNTDOWN_TICK / COUNTDOWN_URGENT fires at most once per integer second
   * per lot (safe across 250ms UI ticks and 1000ms HTTP Live Sync polls).
   */
  public playCountdownTickForSecond(remainingSeconds: number, lotKey: string = 'default'): void {
    if (typeof window === 'undefined' || !this.isUnlocked) return;
    if (remainingSeconds <= 0) return;
    const secInt = Math.ceil(remainingSeconds);
    const key = `${lotKey}:${secInt}`;
    if (this.lastCountdownKey === key) return;
    this.lastCountdownKey = key;
    this.playSound(secInt <= 3 ? 'countdown-urgent' : 'countdown-tick');
  }

  // --- Sound Effects System ---
  public playSound(key: SoundEffectKey, options?: { volumeMultiplier?: number }): void {
    if (typeof window === 'undefined') return;
    if (!this.isUnlocked) return;

    const baseEffectiveVolume = this.getEffectiveSfxVolume();
    if (baseEffectiveVolume <= 0) return;

    // Per-sound cooldown prevents stacking/clipping during rapid bids or HTTP polling
    const cooldownMs = SFX_COOLDOWN_MS[key] ?? 0;
    const now = Date.now();
    if (cooldownMs > 0) {
      const prevTime = this.lastPlayedByKey.get(key) ?? 0;
      if (now - prevTime < cooldownMs) return;
    }
    this.lastPlayedByKey.set(key, now);

    const src = SOUND_PATHS[key];
    if (!src) return;

    const defaultGain = DEFAULT_SFX_GAIN[key] ?? 1;
    const multiplier = options?.volumeMultiplier ?? 1;
    const finalVolume = Math.max(0, Math.min(1, baseEffectiveVolume * defaultGain * multiplier));

    if (DUCK_TRIGGER_SOUNDS.has(key)) {
      this.duckMusic(0.4, key === 'mega-bid' ? 1150 : 1300);
    }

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

  private getOrCreateWebAudioContext(): AudioContext | null {
    if (typeof window === 'undefined' || !this.isUnlocked) return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.webAudioCtx || this.webAudioCtx.state === 'closed') {
      this.webAudioCtx = new AudioCtx();
    }
    if (this.webAudioCtx.state === 'suspended') {
      this.webAudioCtx.resume().catch(() => {});
    }
    return this.webAudioCtx;
  }

  /**
   * Starts subtle Web Audio stadium crowd atmosphere during the pre-auction countdown.
   * Safe when muted or before user interaction; always cleans up via stopCrowdAmbience().
   */
  public startCrowdAmbience(): void {
    if (typeof window === 'undefined' || !this.isUnlocked) return;
    const vol = this.getEffectiveSfxVolume();
    if (vol <= 0 || this.crowdNodes) return;

    try {
      const ctx = this.getOrCreateWebAudioContext();
      if (!ctx) return;

      const sampleRate = ctx.sampleRate;
      const bufferLength = sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferLength, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferLength; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.32;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 520;
      bandpass.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        Math.max(0.01, vol * 0.14),
        ctx.currentTime + 0.6
      );

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.45;
      lfoGain.gain.value = 0.03 * vol;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);

      source.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(ctx.destination);

      source.start();
      lfo.start();
      this.crowdNodes = { source, gain, lfo };
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  public stopCrowdAmbience(): void {
    if (!this.crowdNodes) return;
    const { source, gain, lfo } = this.crowdNodes;
    this.crowdNodes = null;
    try {
      if (this.webAudioCtx && this.webAudioCtx.state === 'running') {
        gain.gain.setTargetAtTime(0.0001, this.webAudioCtx.currentTime, 0.08);
      }
      setTimeout(() => {
        try {
          source.stop();
          lfo.stop();
          source.disconnect();
          lfo.disconnect();
          gain.disconnect();
        } catch {
          // ignore cleanup errors
        }
      }, 150);
    } catch {
      // ignore
    }
  }

  public playBroadcastCountdownTick(remaining: number): void {
    if (typeof window === 'undefined' || !this.isUnlocked) return;
    if (this.getEffectiveSfxVolume() <= 0) return;
    this.playSound(remaining <= 2 ? 'countdown-urgent' : 'countdown-tick', {
      volumeMultiplier: 0.85,
    });
  }

  public playOpeningAnnouncement(): void {
    if (typeof window === 'undefined' || !this.isUnlocked) return;
    const vol = this.getEffectiveSfxVolume();
    if (vol <= 0) return;
    this.playSound('auction-start', { volumeMultiplier: 0.9 });
    try {
      const ctx = this.getOrCreateWebAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        g.gain.setValueAtTime(0.0001, now + idx * 0.06);
        g.gain.linearRampToValueAtTime(vol * 0.08, now + idx * 0.06 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.42);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.45);
      });
    } catch {
      // ignore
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
      'mega-bid',
      'outbid-alert',
      'lot-pass',
      'gavel-slam',
      'ready-check',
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
