export interface MicAudioState {
  isLive: boolean;
  isSpeaking: boolean;
  volume: number; // 0..1 normalized RMS
  bands: number[]; // 12 frequency bins 0..1
  hasHardwareStream: boolean;
}

type Listener = (state: MicAudioState) => void;

const BAND_COUNT = 12;

class MicAudioMonitor {
  private listeners = new Set<Listener>();
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;
  private rafId = 0;
  private state: MicAudioState = {
    isLive: false,
    isSpeaking: false,
    volume: 0,
    bands: new Array(BAND_COUNT).fill(0),
    hasHardwareStream: false,
  };

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): MicAudioState {
    return this.state;
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  private emit(next: MicAudioState) {
    this.state = next;
    this.listeners.forEach((cb) => cb(next));
  }

  async start(): Promise<{ ok: boolean; hasHardwareStream: boolean }> {
    this.stop(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.stream = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        this.audioCtx = ctx;
        this.analyser = analyser;
        this.dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
      this.emit({
        isLive: true,
        isSpeaking: false,
        volume: 0.08,
        bands: new Array(BAND_COUNT).fill(0.08),
        hasHardwareStream: true,
      });
      this.loop();
      return { ok: true, hasHardwareStream: true };
    } catch {
      // Permission blocked or headless device without mic hardware: keep mic session state clean without faking mic audio
      this.emit({
        isLive: true,
        isSpeaking: false,
        volume: 0,
        bands: new Array(BAND_COUNT).fill(0),
        hasHardwareStream: false,
      });
      return { ok: true, hasHardwareStream: false };
    }
  }

  private loop = () => {
    if (!this.state.isLive || !this.analyser || !this.dataArray) return;
    this.analyser.getByteFrequencyData(this.dataArray);

    const bands: number[] = [];
    let sum = 0;
    const step = Math.max(1, Math.floor(this.dataArray.length / BAND_COUNT));
    for (let i = 0; i < BAND_COUNT; i++) {
      const idx = Math.min(this.dataArray.length - 1, i * step);
      const val = this.dataArray[idx] / 255;
      bands.push(val);
      sum += val;
    }
    const avg = sum / BAND_COUNT;
    const volume = Math.min(1, avg * 1.65);

    this.emit({
      isLive: true,
      isSpeaking: volume > 0.06,
      volume,
      bands,
      hasHardwareStream: true,
    });

    this.rafId = window.requestAnimationFrame(this.loop);
  };

  stop(notify = true) {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.dataArray = null;
    if (notify) {
      this.emit({
        isLive: false,
        isSpeaking: false,
        volume: 0,
        bands: new Array(BAND_COUNT).fill(0),
        hasHardwareStream: false,
      });
    }
  }
}

export const micAudioMonitor = new MicAudioMonitor();
