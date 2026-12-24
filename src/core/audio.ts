import chop1 from '../assets/sfx/chop1.mp3';
import chop2 from '../assets/sfx/chop2.mp3';
import chop3 from '../assets/sfx/chop3.mp3';
import rockBreak from '../assets/sfx/rock_break.mp3';
import rockHit1 from '../assets/sfx/rock_hit1.mp3';
import rockHit2 from '../assets/sfx/rock_hit2.mp3';
import rockHit3 from '../assets/sfx/rock_hit3.mp3';
import treeFall from '../assets/sfx/tree_fall.mp3';
import birdMusic from '../assets/environment/birds_loop.mp3';
import rain from '../assets/environment/rain_loop.mp3';
import type { SafeStorage } from './storage';
import type { SfxName } from './types';

type ZzfxParams = readonly (number | undefined)[];

// Procedural ZzFX presets (MIT License — adapted from Frank Force's ZzFX micro-synth).
type SampleName = 'chop' | 'treefall' | 'rockhit' | 'rockbreak';
type AmbientName = 'birds' | 'rain';

/** Recorded sounds; several takes of one blow keep it from sounding mechanical. */
const SAMPLES: Record<SampleName, readonly string[]> = {
  chop: [chop1, chop2, chop3],
  treefall: [treeFall],
  rockhit: [rockHit1, rockHit2, rockHit3],
  rockbreak: [rockBreak],
};

const AMBIENT: Record<AmbientName, string> = {
  birds: birdMusic,
  rain,
};

const SFX_PRESETS: Record<Exclude<SfxName, SampleName | 'pickup'>, ZzfxParams> = {
  start: [0.9, , 523.25, 0.01, 0.08, 0.18, 1, 1.4, , , 160, 0.05],
  hit: [1.1, , 170, 0.01, 0.09, 0.22, 4, 2.2, -8, , , , , 0.6],
  gameover: [1.0, , 290, 0.02, 0.18, 0.45, 2, 1.1, -6, , -80, 0.08],
  pause: [0.6, , 440, 0.01, 0.03, 0.08, 0, 1.0],
};

const MUTE_KEY = 'etheria_muted';

/**
 * Recorded effects, procedural SFX and looping environment audio with iOS Safari unlock.
 */
export class AudioEngine {
  private readonly storage: SafeStorage;
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private unlocked = false;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly ambientRequested = new Map<AmbientName, number>();
  private readonly ambientSources = new Map<AmbientName, { source: AudioBufferSourceNode; gain: GainNode }>();

  private readonly handleUnlock = (): void => {
    this.unlock();
  };

  private readonly handleVisibility = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      this.resumeIfNeeded();
    }
  };

  constructor(storage: SafeStorage) {
    this.storage = storage;
    this.muted = storage.getItem(MUTE_KEY) === '1';

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      window.addEventListener('pointerdown', this.handleUnlock, { passive: true });
      window.addEventListener('keydown', this.handleUnlock, { passive: true });
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    this.storage.setItem(MUTE_KEY, next ? '1' : '0');
    if (next) this.stopAmbient();
    else this.startRequestedAmbient();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
      void this.loadSamples(this.ctx);
      void this.loadAmbient(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;
  }

  private resumeIfNeeded(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => this.startRequestedAmbient());
    }
  }

  /** Birdsong on dry days; rain is only heard while it is raining. */
  setEnvironment(hour: number, rainIntensity: number): void {
    const daylight = hour >= 5 && hour < 20;
    this.setAmbient('birds', daylight && rainIntensity === 0, 0.22);
    this.setAmbient('rain', rainIntensity > 0, 0.35 * rainIntensity);
  }

  private setAmbient(name: AmbientName, enabled: boolean, volume: number): void {
    if (!enabled) {
      this.ambientRequested.delete(name);
      this.stopAmbient(name);
      return;
    }
    this.ambientRequested.set(name, volume);
    const active = this.ambientSources.get(name);
    if (active && this.ctx) {
      active.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.08);
    } else {
      this.startAmbient(name, volume);
    }
  }

  private startRequestedAmbient(): void {
    for (const [name, volume] of this.ambientRequested) this.startAmbient(name, volume);
  }

  private startAmbient(name: AmbientName, volume: number): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || this.ambientSources.has(name)) return;
    const buffer = this.buffers.get(AMBIENT[name]);
    if (!buffer) return;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(this.ctx.destination);
    source.start();
    this.ambientSources.set(name, { source, gain });
  }

  private stopAmbient(name?: AmbientName): void {
    const stop = (key: AmbientName): void => {
      const active = this.ambientSources.get(key);
      if (!active) return;
      active.source.stop();
      active.source.disconnect();
      active.gain.disconnect();
      this.ambientSources.delete(key);
    };
    if (name) stop(name);
    else for (const key of this.ambientSources.keys()) stop(key);
  }

  play(name: SfxName): void {
    if (this.muted) return;
    if (!this.unlocked) {
      this.unlock();
    }
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (name === 'pickup') this.playPickup();
    else if (name in SAMPLES) this.playSample(SAMPLES[name as SampleName]);
    else this.playZzfx(SFX_PRESETS[name as Exclude<SfxName, SampleName | 'pickup'>]);
  }

  private playPickup(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 880];
    for (let i = 0; i < notes.length; i++) {
      const oscillator = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = notes[i];
      const start = now + i * 0.075;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      oscillator.connect(gain);
      gain.connect(this.ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.24);
    }
  }

  /** A sound that fails to load is simply silent. */
  private async loadSamples(ctx: AudioContext): Promise<void> {
    await Promise.all(Object.values(SAMPLES).flat().map(async (url) => {
      try {
        const data = await (await fetch(url)).arrayBuffer();
        this.buffers.set(url, await ctx.decodeAudioData(data));
      } catch {
        // Offline or unsupported.
      }
    }));
  }

  private async loadAmbient(ctx: AudioContext): Promise<void> {
    await Promise.all(Object.values(AMBIENT).map(async (url) => {
      try {
        const data = await (await fetch(url)).arrayBuffer();
        this.buffers.set(url, await ctx.decodeAudioData(data));
      } catch {
        // Offline or unsupported.
      }
    }));
    this.startRequestedAmbient();
  }

  private playSample(takes: readonly string[]): void {
    const buffer = this.buffers.get(takes[Math.floor(Math.random() * takes.length)]);
    if (!this.ctx || !buffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);
    source.start();
  }

  private playZzfx(params: ZzfxParams): void {
    if (!this.ctx) return;
    const [
      volume = 1,
      randomness = 0.05,
      frequency = 220,
      attack = 0,
      sustain = 0,
      release = 0.1,
      shape = 0,
      shapeCurve = 1,
      slide = 0,
      deltaSlide = 0,
      pitchJump = 0,
      pitchJumpTime = 0,
      repeatTime = 0,
      noise = 0,
      modulation = 0,
      bitCrush = 0,
      delay = 0,
      sustainVolume = 1,
      decay = 0,
      tremolo = 0,
    ] = params;

    const sampleRate = this.ctx.sampleRate || 44100;
    const pi2 = Math.PI * 2;
    let startSlide = (slide * 500 * pi2) / sampleRate / sampleRate;
    const startFrequency =
      (frequency * (1 + randomness * 2 * Math.random() - randomness) * pi2) / sampleRate;

    const attackSamples = Math.max(1, (attack * sampleRate) | 0);
    const decaySamples = (decay * sampleRate) | 0;
    const sustainSamples = (sustain * sampleRate) | 0;
    const releaseSamples = Math.max(1, (release * sampleRate) | 0);
    const delaySamples = (delay * sampleRate) | 0;
    const length = attackSamples + decaySamples + sustainSamples + releaseSamples + delaySamples;
    if (length <= 0) return;

    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let tm = 0;
    let j = 1;
    let r = 0;
    let c = 0;
    let s = 0;
    let f = startFrequency;
    const slideAccel = (deltaSlide * 500 * pi2) / sampleRate ** 3;
    const jumpFreq = (pitchJump * pi2) / sampleRate;
    const jumpSamples = (pitchJumpTime * sampleRate) | 0;
    const repeatSamples = (repeatTime * sampleRate) | 0;

    for (let i = 0; i < length; i++) {
      if (!(++c % ((bitCrush * 100) | 0))) {
        s = shape
          ? shape > 1
            ? shape > 2
              ? shape > 3
                ? Math.sin((tm % pi2) ** 3)
                : Math.max(Math.min(Math.tan(tm), 1), -1)
              : 1 - (((((2 * tm) / pi2) % 2) + 2) % 2)
            : 1 - 4 * Math.abs(Math.round(tm / pi2) - tm / pi2)
          : Math.sin(tm);

        s =
          (repeatSamples ? 1 - tremolo + tremolo * Math.sin((pi2 * i) / repeatSamples) : 1) *
          (s < 0 ? -1 : 1) *
          Math.abs(s) ** shapeCurve *
          volume *
          0.25;

        if (i < attackSamples) {
          s *= i / attackSamples;
        } else if (i < attackSamples + decaySamples) {
          s *= 1 - ((i - attackSamples) / decaySamples) * (1 - sustainVolume);
        } else if (i < attackSamples + decaySamples + sustainSamples) {
          s *= sustainVolume;
        } else if (i < length - delaySamples) {
          s *= ((length - i - delaySamples) / releaseSamples) * sustainVolume;
        } else {
          s = 0;
        }

        if (delaySamples && i >= delaySamples) {
          s = s / 2 + data[i - delaySamples] / 2;
        }
      }

      f += startSlide += slideAccel;
      tm += f * (1 + Math.sin(tm * modulation)) + (noise ? noise * (Math.random() * 2 - 1) : 0);

      if (repeatSamples && ++r > repeatSamples) {
        r = 0;
        f = startFrequency;
        j = 1;
      }
      if (jumpSamples && j && i > jumpSamples) {
        f += jumpFreq;
        j = 0;
      }
      b0 = s;
      data[i] = b0;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);
    source.start();
  }

  dispose(): void {
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      window.removeEventListener('pointerdown', this.handleUnlock);
      window.removeEventListener('keydown', this.handleUnlock);
      document.removeEventListener('visibilitychange', this.handleVisibility);
    }
    this.stopAmbient();
    this.ambientRequested.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
