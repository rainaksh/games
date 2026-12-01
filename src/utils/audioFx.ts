class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  tap() {
    this.playTone(540, 0.06, 'triangle', 0.05);
  }

  coin() {
    this.playTone(987.77, 0.1, 'sine', 0.08, 0);
    this.playTone(1318.51, 0.18, 'sine', 0.09, 0.07);
  }

  gift() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 0.16, 'triangle', 0.07, idx * 0.06);
    });
  }

  dice() {
    [220, 310, 260, 420].forEach((f, idx) => {
      this.playTone(f, 0.05, 'square', 0.035, idx * 0.045);
    });
  }

  victory() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, idx) => {
      this.playTone(f, 0.22, 'triangle', 0.08, idx * 0.08);
    });
  }

  error() {
    this.playTone(210, 0.15, 'sawtooth', 0.05, 0);
  }
}

export const audioFx = new SoundEngine();
