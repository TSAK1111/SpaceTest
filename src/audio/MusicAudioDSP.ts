/**
 * Web Audio API Digital Signal Processing (DSP) Engine
 * Provides real-time Bass Boost, Mid, Treble, Preamp Amplifier, Spectrum Analyzer,
 * Adaptive Beat Detection, and External Audio Capture (Tab Audio / Microphone).
 */

export interface EqualizerSettings {
  bass: number;       // -10dB to +18dB
  mid: number;        // -10dB to +12dB
  treble: number;     // -10dB to +14dB
  amplifier: number;  // 1.0x to 2.5x
  presetName: string;
}

export interface AudioFrameAnalysis {
  bass: number;         // 0..1 smoothed low-frequency energy
  mid: number;          // 0..1 smoothed mid-frequency energy
  treble: number;       // 0..1 smoothed high-frequency energy
  energy: number;       // 0..1 overall energy
  isBeat: boolean;      // true on beat transient frame
  beatStrength: number; // 0..1 decaying beat impulse
  source: 'element' | 'tab' | 'mic' | 'pulse' | 'idle';
}

export const EQ_PRESETS: Record<string, EqualizerSettings> = {
  flat: {
    bass: 0,
    mid: 0,
    treble: 0,
    amplifier: 1.0,
    presetName: 'Padrão (Flat)'
  },
  bassBoost: {
    bass: 14,
    mid: -1,
    treble: 4,
    amplifier: 1.4,
    presetName: 'Bass Boost Cósmico'
  },
  subwoofer: {
    bass: 18,
    mid: -3,
    treble: 2,
    amplifier: 1.6,
    presetName: 'Subwoofer Extremo'
  },
  electronic: {
    bass: 13,
    mid: -2,
    treble: 8,
    amplifier: 1.45,
    presetName: 'Synthwave / Eletrônica'
  },
  cinema: {
    bass: 10,
    mid: 2,
    treble: 7,
    amplifier: 1.35,
    presetName: 'Cinema Sci-Fi'
  },
  vocal: {
    bass: -2,
    mid: 6,
    treble: 4,
    amplifier: 1.1,
    presetName: 'Voz / Cristalino'
  }
};

/**
 * Pure helper to compute normalized bass/mid/treble/energy from an FFT byte array.
 */
/** Real frequency bands from FFT bins, independent of device sample rate. */
export function computeFrequencyBands(freqData: Uint8Array, sampleRate = 48000): {
  bass: number; mid: number; treble: number; energy: number;
} {
  const len = freqData.length;
  if (!len || !Number.isFinite(sampleRate) || sampleRate <= 0) return { bass:0, mid:0, treble:0, energy:0 };
  const hzPerBin = sampleRate / (2 * len);
  let bassSum = 0, midSum = 0, trebleSum = 0, bassCount = 0, midCount = 0, trebleCount = 0;
  for (let i=1;i<len;i++) {
    const hz = i * hzPerBin;
    const value = freqData[i] / 255;
    if (hz < 250) { bassSum += value; bassCount++; }
    else if (hz < 3500) { midSum += value; midCount++; }
    else if (hz <= 14000) { trebleSum += value; trebleCount++; }
  }
  const bass = bassSum/Math.max(1,bassCount);
  const mid = midSum/Math.max(1,midCount);
  const treble = trebleSum/Math.max(1,trebleCount);
  return {bass,mid,treble,energy:bass*0.5+mid*0.32+treble*0.18};
}

/** Map the cached FFT onto logarithmic display bands, preserving wide-band peaks. */
export function spectrumDisplayBands(input: Uint8Array, output: Uint8Array, sampleRate = 48000): void {
  output.fill(0);
  if (!input.length || !output.length || !Number.isFinite(sampleRate) || sampleRate <= 0) return;
  const hzPerBin = sampleRate / (2 * input.length);
  const minHz = Math.max(35,hzPerBin);
  const maxHz = Math.min(16000,sampleRate/2);
  if (maxHz <= minHz) return;
  for (let i=0;i<output.length;i++) {
    const lo = Math.min(input.length-1,Math.max(1,Math.floor(minHz * (maxHz/minHz)**(i/output.length) / hzPerBin)));
    const hi = Math.min(input.length,Math.max(lo+1,Math.ceil(minHz * (maxHz/minHz)**((i+1)/output.length) / hzPerBin)));
    let peak = 0;
    for (let bin = lo; bin < hi; bin++) peak = Math.max(peak,input[bin]);
    output[i] = peak;
  }
}

export class MusicAudioDSP {
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private externalStream: MediaStream | null = null;
  private externalSource: MediaStreamAudioSourceNode | null = null;
  private externalAnalyser: AnalyserNode | null = null;
  private captureRevision = 0;
  private fftActive = false;
  private externalMode: 'none' | 'tab' | 'mic' = 'none';

  private bassFilter: BiquadFilterNode | null = null;
  private midFilter: BiquadFilterNode | null = null;
  private trebleFilter: BiquadFilterNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private ampGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private connectedElement: HTMLAudioElement | null = null;
  private isInitialized = false;

  private currentSettings: EqualizerSettings = { ...EQ_PRESETS.flat };
  private fftBuffer = new Uint8Array(1024);
  private bassHistory = 0.18;
  private lastBeatTime = 0;
  private beatStrength = 0;
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothTreble = 0;
  private smoothEnergy = 0;
  private pulsePhase = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtxClass();
    }
    return this.ctx;
  }

  /**
   * Initializes and attaches the DSP node graph to an HTMLAudioElement.
   */
  public attach(audioEl: HTMLAudioElement): void {
    if (this.connectedElement === audioEl && this.isInitialized) return;

    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      // Create nodes
      this.source = ctx.createMediaElementSource(audioEl);

      // 0. Sub-sonic cleanup high-pass (removes inaudible rumble that triggers false limiting)
      const subCut = ctx.createBiquadFilter();
      subCut.type = 'highpass';
      subCut.frequency.value = 24;
      subCut.Q.value = 0.7;

      // 1. Bass filter (Low-Shelf at 80 Hz)
      this.bassFilter = ctx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 80;
      this.bassFilter.gain.value = this.currentSettings.bass;

      // 2. Mid filter (Peaking at 1000 Hz)
      this.midFilter = ctx.createBiquadFilter();
      this.midFilter.type = 'peaking';
      this.midFilter.frequency.value = 1000;
      this.midFilter.Q.value = 0.9;
      this.midFilter.gain.value = this.currentSettings.mid;

      // 3. Treble filter (High-Shelf at 5500 Hz)
      this.trebleFilter = ctx.createBiquadFilter();
      this.trebleFilter.type = 'highshelf';
      this.trebleFilter.frequency.value = 5500;
      this.trebleFilter.gain.value = this.currentSettings.treble;

      // 3b. Gentle air shelf (11.5 kHz) for sparkling open clarity
      this.airFilter = ctx.createBiquadFilter();
      this.airFilter.type = 'highshelf';
      this.airFilter.frequency.value = 11500;
      this.airFilter.gain.value = Math.max(0, this.currentSettings.treble * 0.25);

      // 4. Preamp Amplifier Gain (1.0x to 2.5x)
      this.ampGain = ctx.createGain();
      this.ampGain.gain.value = this.currentSettings.amplifier;

      // 5. Musical Dynamics Compressor / Soft Limiter (warm punch without harsh pumping)
      this.limiter = ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -3.0;
      this.limiter.knee.value = 12;
      this.limiter.ratio.value = 8;
      this.limiter.attack.value = 0.005;
      this.limiter.release.value = 0.18;

      // 6. Higher-resolution Analyser for tighter beat sync & spectral accuracy
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.74;
      this.fftBuffer = new Uint8Array(this.analyser.frequencyBinCount);

      // Connect DSP chain
      this.source.connect(subCut);
      subCut.connect(this.bassFilter);
      this.bassFilter.connect(this.midFilter);
      this.midFilter.connect(this.trebleFilter);
      this.trebleFilter.connect(this.airFilter);
      this.airFilter.connect(this.ampGain);
      this.ampGain.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      this.connectedElement = audioEl;
      this.isInitialized = true;
    } catch (e) {
      console.warn('[MusicAudioDSP] Web Audio API init warning:', e);
    }
  }

  /**
   * Captures browser tab audio (ideal for Spotify Web, YouTube Music, Apple Music Web)
   * so the universe synchronizes to real FFT beats and frequencies!
   */
  public async captureTabAudio(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      return false;
    }
    try {
      this.stopExternalCapture();
      const revision = this.captureRevision;
      const ctx = this.ensureContext();
      if (!ctx) return false;
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        } as MediaTrackConstraints
      });

      if (revision !== this.captureRevision) { stream.getTracks().forEach(t=>t.stop()); return false; }
      if (ctx.state === 'suspended') void ctx.resume().catch(()=>{});
      // Immediately stop video tracks — we only need audio analysis
      stream.getVideoTracks().forEach(t => t.stop());

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach(t => t.stop());
        return false;
      }

      audioTracks[0].addEventListener('ended', () => {
        if (revision === this.captureRevision) this.stopExternalCapture();
      });

      this.externalStream = stream;
      this.externalSource = ctx.createMediaStreamSource(stream);
      this.externalAnalyser = ctx.createAnalyser();
      this.externalAnalyser.fftSize = 2048;
      this.externalAnalyser.smoothingTimeConstant = 0.70;
      this.externalSource.connect(this.externalAnalyser);
      this.externalMode = 'tab';
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Captures microphone input so external speakers (desktop Spotify / phone / stereo)
   * drive real-time universe explosions and lighting.
   */
  public async captureMicAudio(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return false;
    }
    try {
      this.stopExternalCapture();
      const revision = this.captureRevision;
      const ctx = this.ensureContext();
      if (!ctx) return false;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });

      if (revision !== this.captureRevision) { stream.getTracks().forEach(t=>t.stop()); return false; }
      if (ctx.state === 'suspended') void ctx.resume().catch(()=>{});
      stream.getAudioTracks().forEach(t => {
        t.addEventListener('ended', () => { if (revision === this.captureRevision) this.stopExternalCapture(); });
      });

      this.externalStream = stream;
      this.externalSource = ctx.createMediaStreamSource(stream);
      this.externalAnalyser = ctx.createAnalyser();
      this.externalAnalyser.fftSize = 2048;
      this.externalAnalyser.smoothingTimeConstant = 0.68;
      this.externalSource.connect(this.externalAnalyser);
      this.externalMode = 'mic';
      return true;
    } catch {
      return false;
    }
  }

  public stopExternalCapture(): void {
    this.captureRevision++;
    if (this.externalStream) {
      this.externalStream.getTracks().forEach(t => t.stop());
      this.externalStream = null;
    }
    if (this.externalSource) {
      try {
        this.externalSource.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.externalSource = null;
    }
    try { this.externalAnalyser?.disconnect(); } catch { /* node already detached */ }
    this.externalAnalyser = null;
    this.externalMode = 'none';
  }

  public getExternalMode(): 'none' | 'tab' | 'mic' {
    return this.externalMode;
  }

  public setBass(dB: number): void {
    if (!Number.isFinite(dB)) return;
    dB = Math.max(-10, Math.min(18, dB));
    this.currentSettings.bass = dB;
    if (this.bassFilter && this.ctx) {
      this.bassFilter.gain.setTargetAtTime(dB, this.ctx.currentTime, 0.05);
    }
  }

  public setMid(dB: number): void {
    if (!Number.isFinite(dB)) return;
    dB = Math.max(-10, Math.min(12, dB));
    this.currentSettings.mid = dB;
    if (this.midFilter && this.ctx) {
      this.midFilter.gain.setTargetAtTime(dB, this.ctx.currentTime, 0.05);
    }
  }

  public setTreble(dB: number): void {
    if (!Number.isFinite(dB)) return;
    dB = Math.max(-10, Math.min(14, dB));
    this.currentSettings.treble = dB;
    if (this.trebleFilter && this.ctx) {
      this.trebleFilter.gain.setTargetAtTime(dB, this.ctx.currentTime, 0.05);
    }
    if (this.airFilter && this.ctx) {
      this.airFilter.gain.setTargetAtTime(Math.max(0, dB * 0.25), this.ctx.currentTime, 0.05);
    }
  }

  public setAmplifier(multiplier: number): void {
    if (!Number.isFinite(multiplier)) return;
    multiplier = Math.max(1, Math.min(2.5, multiplier));
    this.currentSettings.amplifier = multiplier;
    if (this.ampGain && this.ctx) {
      this.ampGain.gain.setTargetAtTime(multiplier, this.ctx.currentTime, 0.05);
    }
  }

  public applyPreset(presetKey: string): EqualizerSettings {
    const preset = EQ_PRESETS[presetKey] || EQ_PRESETS.flat;
    this.currentSettings = { ...preset };
    this.setBass(preset.bass);
    this.setMid(preset.mid);
    this.setTreble(preset.treble);
    this.setAmplifier(preset.amplifier);
    return this.currentSettings;
  }

  public getSettings(): EqualizerSettings {
    return { ...this.currentSettings };
  }

  public getByteFrequencyData(outputArray: Uint8Array): void {
    if (this.fftActive) spectrumDisplayBands(this.fftBuffer,outputArray,this.ctx?.sampleRate || 48000);
    else outputArray.fill(0);
  }

  /** Release all media resources and invalidate pending capture prompts. */
  public dispose(): void {
    this.stopExternalCapture();
    for (const node of [this.source,this.bassFilter,this.midFilter,this.trebleFilter,this.airFilter,this.ampGain,this.limiter,this.analyser]) {
      try { node?.disconnect(); } catch { /* disconnected */ }
    }
    this.source = null;
    this.bassFilter = this.midFilter = this.trebleFilter = this.airFilter = null;
    this.ampGain = null; this.limiter = null; this.analyser = null;
    this.connectedElement = null;
    this.isInitialized = false;
    this.fftActive = false;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(()=>{});
  }

  /**
   * Computes smoothed real-time audio bands + adaptive beat detection.
   * Falls back to a smooth BPM-locked pulse when a cross-origin embed (Spotify/Apple/YT)
   * is playing without external Tab/Mic audio capture.
   */
  public sampleFrameAnalysis(
    out: AudioFrameAnalysis,
    dt: number,
    options: { isEmbedPlaying: boolean; bpm: number; isElementPlaying: boolean }
  ): AudioFrameAnalysis {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const safeDt = Math.min(0.08, Math.max(0.001, dt));
    let isBeat = false;

    const useExternal = this.externalAnalyser !== null && this.externalMode !== 'none';
    const useElement = !useExternal && this.analyser !== null && options.isElementPlaying;
    this.fftActive = useExternal || useElement;

    if (useExternal || useElement) {
      const target = useExternal ? this.externalAnalyser! : this.analyser!;
      if (this.fftBuffer.length !== target.frequencyBinCount) {
        this.fftBuffer = new Uint8Array(target.frequencyBinCount);
      }
      target.getByteFrequencyData(this.fftBuffer as unknown as Uint8Array<ArrayBuffer>);
      const bands = computeFrequencyBands(this.fftBuffer,this.ctx?.sampleRate || 48000);

      // Smooth upward fast, downward slightly slower for crisp musical punch
      const up = 1 - Math.exp(-26 * safeDt);
      const down = 1 - Math.exp(-10 * safeDt);

      this.smoothBass += (bands.bass - this.smoothBass) * (bands.bass > this.smoothBass ? up : down);
      this.smoothMid += (bands.mid - this.smoothMid) * (bands.mid > this.smoothMid ? up : down);
      this.smoothTreble += (bands.treble - this.smoothTreble) * (bands.treble > this.smoothTreble ? up : down);
      this.smoothEnergy += (bands.energy - this.smoothEnergy) * (bands.energy > this.smoothEnergy ? up : down);

      // Adaptive moving average beat detector on bass energy
      this.bassHistory += (bands.bass - this.bassHistory) * Math.min(1, safeDt * 1.8);
      const threshold = Math.max(0.24, this.bassHistory * 1.28);

      if (bands.bass > threshold && now - this.lastBeatTime > 240) {
        isBeat = true;
        this.lastBeatTime = now;
        this.beatStrength = Math.min(1.0, 0.55 + (bands.bass - this.bassHistory) * 1.4);
      } else {
        this.beatStrength *= Math.exp(-6.5 * safeDt);
      }

      out.bass = this.smoothBass;
      out.mid = this.smoothMid;
      out.treble = this.smoothTreble;
      out.energy = this.smoothEnergy;
      out.isBeat = isBeat;
      out.beatStrength = this.beatStrength;
      out.source = useExternal && this.externalMode !== 'none' ? this.externalMode : 'element';
      return out;
    }

    // Smooth BPM-locked musical pulse for cross-origin streaming embeds (Spotify / YouTube Music / Apple Music)
    if (options.isEmbedPlaying) {
      const bpm = Math.max(60, Math.min(180, options.bpm || 105));
      const beatFreq = bpm / 60;
      const prevFloor = Math.floor(this.pulsePhase);
      this.pulsePhase += beatFreq * safeDt;
      const currFloor = Math.floor(this.pulsePhase);
      const phaseFrac = this.pulsePhase - currFloor;

      if (currFloor > prevFloor) {
        isBeat = true;
        this.beatStrength = currFloor % 4 === 0 ? 0.95 : 0.62;
      } else {
        this.beatStrength *= Math.exp(-5.8 * safeDt);
      }

      const kick = Math.pow(Math.max(0, 1 - phaseFrac * 1.9), 2.4);
      const barSwell = 0.5 + 0.5 * Math.sin(this.pulsePhase * 0.25 * Math.PI * 2);
      const shimmer = 0.5 + 0.5 * Math.sin(this.pulsePhase * 2.0 * Math.PI * 2 + 0.8);

      this.smoothBass = kick * 0.72 + barSwell * 0.22;
      this.smoothMid = 0.28 + barSwell * 0.42 + kick * 0.14;
      this.smoothTreble = 0.18 + shimmer * 0.36;
      this.smoothEnergy = this.smoothBass * 0.5 + this.smoothMid * 0.32 + this.smoothTreble * 0.18;

      out.bass = this.smoothBass;
      out.mid = this.smoothMid;
      out.treble = this.smoothTreble;
      out.energy = this.smoothEnergy;
      out.isBeat = isBeat;
      out.beatStrength = this.beatStrength;
      out.source = 'pulse';
      return out;
    }

    // Idle decay
    const decay = Math.exp(-4.5 * safeDt);
    this.smoothBass *= decay;
    this.smoothMid *= decay;
    this.smoothTreble *= decay;
    this.smoothEnergy *= decay;
    this.beatStrength *= decay;

    out.bass = this.smoothBass;
    out.mid = this.smoothMid;
    out.treble = this.smoothTreble;
    out.energy = this.smoothEnergy;
    out.isBeat = false;
    out.beatStrength = this.beatStrength;
    out.source = 'idle';
    return out;
  }

  public resumeContext(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
}
