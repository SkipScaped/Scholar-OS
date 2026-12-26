// Studio-grade zero-dependency Web Audio Type-Beat Synthesizer & Voiceover Mixer.
// Supports 3 distinct beat styles, auto-ducking during voiceover, live equalizer values,
// and direct MediaStreamDestination routing so downloadable videos capture exact audio.

export type BeatStyleId = 'lofi-trap' | 'synth-trap' | 'ambient-pulse' | 'midnight-drill';

export interface BeatStyleMeta {
  id: BeatStyleId;
  label: string;
  bpm: number;
  chords: readonly (readonly number[])[];
  bassLine: readonly number[];
  melody: readonly number[];
  kickSteps: readonly number[];
  snareSteps: readonly number[];
  hatSteps: readonly number[];
}

export const BEAT_STYLES: readonly BeatStyleMeta[] = [
  {
    id: 'lofi-trap',
    label: 'Lo-Fi Type Beat (84 BPM)',
    bpm: 84,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0],  // Gadd9
    ],
    bassLine: [130.81, 110.0, 87.31, 98.0],
    melody: [523.25, 0, 659.25, 587.33, 493.88, 0, 392.0, 440.0, 523.25, 0, 783.99, 659.25, 587.33, 0, 493.88, 0],
    kickSteps: [0, 3, 8, 10, 14],
    snareSteps: [4, 12],
    hatSteps: [0, 2, 4, 6, 8, 10, 11, 12, 14, 15],
  },
  {
    id: 'synth-trap',
    label: 'Synth Trap Beat (132 BPM)',
    bpm: 132,
    chords: [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G
      [164.81, 196.0, 246.94, 329.63], // Em7
    ],
    bassLine: [55.0, 43.65, 49.0, 41.2],
    melody: [440.0, 523.25, 0, 659.25, 523.25, 0, 440.0, 392.0, 440.0, 587.33, 0, 659.25, 783.99, 659.25, 587.33, 0],
    kickSteps: [0, 6, 8, 11, 14],
    snareSteps: [4, 12],
    hatSteps: [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  },
  {
    id: 'ambient-pulse',
    label: 'Chill Pulse (96 BPM)',
    bpm: 96,
    chords: [
      [261.63, 329.63, 392.0, 523.25],
      [246.94, 293.66, 392.0, 493.88],
      [220.0, 261.63, 329.63, 440.0],
      [174.61, 220.0, 261.63, 392.0],
    ],
    bassLine: [130.81, 123.47, 110.0, 87.31],
    melody: [659.25, 0, 587.33, 0, 523.25, 0, 493.88, 0, 659.25, 0, 783.99, 0, 659.25, 0, 523.25, 0],
    kickSteps: [0, 4, 8, 12],
    snareSteps: [4, 12],
    hatSteps: [2, 6, 10, 14],
  },
  {
    id: 'midnight-drill',
    label: 'Midnight Drill Flow (140 BPM)',
    bpm: 140,
    chords: [
      [261.63, 311.13, 392.0, 466.16], // Cm7
      [207.65, 261.63, 311.13, 392.0], // Abmaj7
      [174.61, 207.65, 261.63, 311.13], // Fm7
      [196.0, 246.94, 293.66, 349.23], // G7
    ],
    bassLine: [65.41, 51.91, 43.65, 49.0],
    melody: [622.25, 0, 587.33, 0, 523.25, 466.16, 0, 392.0, 622.25, 0, 783.99, 0, 698.46, 0, 587.33, 466.16],
    kickSteps: [0, 3, 7, 10, 13],
    snareSteps: [4, 11, 14],
    hatSteps: [0, 2, 3, 4, 6, 8, 9, 10, 12, 13, 14, 15],
  },
];

export type PromoVoiceId = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr' | 'Aoede';

export const PROMO_VOICES: readonly { id: PromoVoiceId; label: string }[] = [
  { id: 'Kore', label: 'Kore (Crisp)' },
  { id: 'Puck', label: 'Puck (Upbeat)' },
  { id: 'Charon', label: 'Charon (Deep)' },
  { id: 'Fenrir', label: 'Fenrir (Bold)' },
  { id: 'Zephyr', label: 'Zephyr (Warm)' },
  { id: 'Aoede', label: 'Aoede (Studio)' },
];

export function decodeBase64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = window.atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/** Schedules a single 16th-note step of a type beat into any AudioContext + destination node. */
export function scheduleBeatStep(
  ctx: BaseAudioContext,
  musicBus: AudioNode,
  noiseBuffer: AudioBuffer,
  style: BeatStyleMeta,
  step: number,
  barIdx: number,
  when: number,
  stepDur: number,
): void {
  const s = step % 16;
  const chord = style.chords[barIdx % style.chords.length];
  const bassFreq = style.bassLine[barIdx % style.bassLine.length];

  // Warm chord pad on beat 1 of each bar
  if (s === 0) {
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(style.id === 'synth-trap' ? 1150 : 880, when);
    padFilter.connect(musicBus);

    const barDur = stepDur * 16;
    for (const freq of chord) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = style.id === 'synth-trap' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(style.id === 'synth-trap' ? 0.032 : 0.06, when + 0.14);
      g.gain.exponentialRampToValueAtTime(0.025, when + barDur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, when + barDur);
      osc.connect(g);
      g.connect(padFilter);
      osc.start(when);
      osc.stop(when + barDur + 0.04);
    }
  }

  // Punchy 808 / sub bass with authentic drill slide on midnight-drill
  if (s === 0 || (style.id === 'synth-trap' && s === 10) || (style.id === 'midnight-drill' && (s === 6 || s === 12))) {
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    const base = style.id === 'synth-trap' || style.id === 'midnight-drill' ? bassFreq : bassFreq * 0.5;
    const startFreq =
      style.id === 'midnight-drill' && s === 12
        ? base * 1.335
        : s === 10
        ? base * 1.12
        : base;
    sub.frequency.setValueAtTime(startFreq, when);
    if (style.id === 'midnight-drill' && s === 12) {
      sub.frequency.exponentialRampToValueAtTime(base * 2.0, when + stepDur * 2.2);
    } else if (style.id === 'midnight-drill' && s === 6) {
      sub.frequency.exponentialRampToValueAtTime(base * 0.89, when + stepDur * 2.5);
    }
    sg.gain.setValueAtTime(0.0001, when);
    sg.gain.exponentialRampToValueAtTime(
      style.id === 'synth-trap' || style.id === 'midnight-drill' ? 0.36 : 0.24,
      when + 0.022,
    );
    sg.gain.exponentialRampToValueAtTime(0.0001, when + stepDur * (s === 0 ? 10 : 4.5));
    sub.connect(sg);
    sg.connect(musicBus);
    sub.start(when);
    sub.stop(when + stepDur * 11);
  }

  // Kick drum
  if (style.kickSteps.includes(s)) {
    const kick = ctx.createOscillator();
    const kg = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(style.id === 'synth-trap' ? 160 : 132, when);
    kick.frequency.exponentialRampToValueAtTime(42, when + 0.13);
    kg.gain.setValueAtTime(0.42, when);
    kg.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
    kick.connect(kg);
    kg.connect(musicBus);
    kick.start(when);
    kick.stop(when + 0.22);
  }

  // Layered Snare / Clap
  if (style.snareSteps.includes(s)) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(style.id === 'lofi-trap' ? 1300 : 1800, when);
    bp.Q.setValueAtTime(0.9, when);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(style.id === 'ambient-pulse' ? 0.12 : 0.24, when);
    ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.15);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(musicBus);
    src.start(when);
    src.stop(when + 0.17);

    // Snare body snap
    const snap = ctx.createOscillator();
    const sng = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(210, when);
    snap.frequency.exponentialRampToValueAtTime(110, when + 0.06);
    sng.gain.setValueAtTime(0.14, when);
    sng.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
    snap.connect(sng);
    sng.connect(musicBus);
    snap.start(when);
    snap.stop(when + 0.08);
  }

  // Crisp Hi-Hat (plus tight roll feel on step 11 / 15)
  if (style.hatSteps.includes(s)) {
    const hat = ctx.createBufferSource();
    hat.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, when);
    const hg = ctx.createGain();
    const accent = s % 4 === 2 ? 0.09 : s === 11 || s === 15 ? 0.07 : 0.05;
    hg.gain.setValueAtTime(accent, when);
    hg.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
    hat.connect(hp);
    hp.connect(hg);
    hg.connect(musicBus);
    hat.start(when);
    hat.stop(when + 0.05);
  }

  // Melodic Type-Beat Pluck / Bell Lead
  const note = style.melody[s % style.melody.length];
  if (note > 0) {
    const lead = ctx.createOscillator();
    const lg = ctx.createGain();
    lead.type = style.id === 'synth-trap' ? 'triangle' : 'sine';
    lead.frequency.setValueAtTime(note, when);
    lg.gain.setValueAtTime(0.0001, when);
    lg.gain.exponentialRampToValueAtTime(style.id === 'synth-trap' ? 0.065 : 0.075, when + 0.015);
    lg.gain.exponentialRampToValueAtTime(0.0001, when + stepDur * 2.2);
    lead.connect(lg);
    lg.connect(musicBus);
    lead.start(when);
    lead.stop(when + stepDur * 2.4);
  }
}

export function createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 0.35);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

class PromoAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private musicGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private beatEnabled = false;
  private style: BeatStyleMeta = BEAT_STYLES[0];
  private stepTimer: number | null = null;
  private stepCounter = 0;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private onBeatStep: ((step: number) => void) | null = null;
  private activeOwner: string | null = null;
  private voiceBufferCache = new Map<string, AudioBuffer>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.12;
      this.compressor.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.38;
      this.musicGain.connect(this.compressor);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 0.95;
      this.voiceGain.connect(this.compressor);

      this.noiseBuffer = createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  claim(owner: string): void {
    if (this.activeOwner && this.activeOwner !== owner) {
      this.stopVoice();
      this.stopBeatLoop();
      this.beatEnabled = false;
      this.onBeatStep = null;
    }
    this.activeOwner = owner;
  }

  isOwner(owner: string): boolean {
    return this.activeOwner === null || this.activeOwner === owner;
  }

  releaseOwner(owner: string): void {
    if (this.activeOwner === owner) {
      this.beatEnabled = false;
      this.stopBeatLoop();
      this.stopVoice();
      this.onBeatStep = null;
      this.activeOwner = null;
    }
  }

  setStyle(styleId: BeatStyleId, owner?: string): void {
    if (owner && !this.isOwner(owner)) return;
    const found = BEAT_STYLES.find((b) => b.id === styleId);
    if (!found) return;
    this.style = found;
    if (this.beatEnabled) {
      this.stopBeatLoop();
      this.startBeatLoop();
    }
  }

  getStyle(): BeatStyleMeta {
    return this.style;
  }

  setBeatListener(fn: ((step: number) => void) | null, owner?: string): void {
    if (owner && !this.isOwner(owner)) return;
    this.onBeatStep = fn;
  }

  setBeatEnabled(enabled: boolean, owner?: string): void {
    if (owner) {
      if (enabled) {
        this.claim(owner);
      } else if (!this.isOwner(owner)) {
        return;
      }
    }
    this.beatEnabled = enabled;
    if (enabled) {
      this.ensureContext();
      this.startBeatLoop();
    } else {
      this.stopBeatLoop();
    }
  }

  private startBeatLoop(): void {
    if (this.stepTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain || !this.noiseBuffer) return;

    const stepMs = (60 / this.style.bpm / 4) * 1000;
    const tick = () => {
      if (!this.beatEnabled || !this.ctx || !this.musicGain || !this.noiseBuffer) return;
      const now = this.ctx.currentTime + 0.015;
      const barIdx = Math.floor(this.stepCounter / 16);
      scheduleBeatStep(
        this.ctx,
        this.musicGain,
        this.noiseBuffer,
        this.style,
        this.stepCounter,
        barIdx,
        now,
        stepMs / 1000,
      );
      this.onBeatStep?.(this.stepCounter);
      this.stepCounter += 1;
    };

    tick();
    this.stepTimer = window.setInterval(tick, stepMs);
  }

  private stopBeatLoop(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  setDucking(active: boolean): void {
    if (!this.ctx || !this.musicGain) return;
    this.musicGain.gain.setTargetAtTime(active ? 0.16 : 0.38, this.ctx.currentTime, 0.08);
  }

  async decodeVoiceBuffer(cacheKey: string, base64Wav: string): Promise<AudioBuffer | null> {
    const existing = this.voiceBufferCache.get(cacheKey);
    if (existing) return existing;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    const ab = decodeBase64ToArrayBuffer(base64Wav);
    const decoded = await ctx.decodeAudioData(ab.slice(0));
    this.voiceBufferCache.set(cacheKey, decoded);
    return decoded;
  }

  getCachedVoiceBuffer(cacheKey: string): AudioBuffer | null {
    return this.voiceBufferCache.get(cacheKey) ?? null;
  }

  stopVoice(owner?: string): void {
    if (owner && !this.isOwner(owner)) return;
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
        this.activeVoiceSource.disconnect();
      } catch {
        // ignore
      }
      this.activeVoiceSource = null;
    }
    this.setDucking(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  playVoiceBuffer(buffer: AudioBuffer, onEnded?: () => void, owner?: string): void {
    if (owner) this.claim(owner);
    this.stopVoice(owner);
    const ctx = this.ensureContext();
    if (!ctx || !this.voiceGain) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.voiceGain);
    this.setDucking(true);
    src.onended = () => {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
      }
      this.setDucking(false);
      onEnded?.();
    };
    this.activeVoiceSource = src;
    src.start(0);
  }

  playTick(pitch = 620): void {
    if (!this.beatEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.15, now + 0.04);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  dispose(): void {
    this.beatEnabled = false;
    this.stopBeatLoop();
    this.stopVoice();
    this.onBeatStep = null;
    this.activeOwner = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        // ignore
      });
      this.ctx = null;
      this.compressor = null;
      this.musicGain = null;
      this.voiceGain = null;
      this.noiseBuffer = null;
    }
  }
}

export const promoAudio = new PromoAudioEngine();
