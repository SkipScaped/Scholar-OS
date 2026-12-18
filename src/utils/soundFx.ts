class SoundFXEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambientNode: { stop: () => void } | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopAmbient();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  playTone(freq: number, duration = 0.08, type: OscillatorType = 'sine', gainVal = 0.06, slideTo?: number) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playWindowOpen() {
    this.playTone(440, 0.09, 'sine', 0.045, 660);
  }

  playWindowClose() {
    this.playTone(520, 0.08, 'sine', 0.04, 300);
  }

  playDockTap() {
    this.playTone(580, 0.055, 'triangle', 0.04, 720);
  }

  playFlip() {
    this.playTone(620, 0.07, 'sine', 0.04, 880);
  }

  playSuccess() {
    this.playTone(523.25, 0.09, 'sine', 0.055);
    setTimeout(() => this.playTone(659.25, 0.11, 'sine', 0.055), 70);
    setTimeout(() => this.playTone(783.99, 0.14, 'sine', 0.05), 140);
  }

  playError() {
    this.playTone(220, 0.12, 'sawtooth', 0.035, 140);
  }

  playPomodoroBell() {
    this.playTone(880, 0.35, 'sine', 0.08, 440);
    setTimeout(() => this.playTone(1046.5, 0.45, 'sine', 0.07), 180);
  }

  toggleAmbientFocus(enable: boolean) {
    if (!enable || this.muted) {
      this.stopAmbient();
      return;
    }
    const ctx = this.getContext();
    if (!ctx || this.ambientNode) return;
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 1.8;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const gain = ctx.createGain();
    gain.gain.value = 0.08;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
    this.ambientNode = {
      stop: () => {
        try {
          noise.stop();
          noise.disconnect();
        } catch {
          // ignore
        }
      },
    };
  }

  stopAmbient() {
    if (this.ambientNode) {
      this.ambientNode.stop();
      this.ambientNode = null;
    }
  }
}

export const soundFx = new SoundFXEngine();
