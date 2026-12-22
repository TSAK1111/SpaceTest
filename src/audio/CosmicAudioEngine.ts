/**
 * CosmicAudioEngine - Synthesized Real-Time Web Audio API Engine
 * Zero external audio files. 100% procedurally synthesized in real time:
 * - Lush binaural cosmic ambient pad with harmonic fifth & stellar wind
 * - Crisp holographic UI clicks & filtered breathy camera whooshes
 * - Layered Supernova riser, seismic explosion, Black Hole suction collapse,
 *   Big Bounce genesis chord, and celestial planet reconstruction chimes.
 */

export class CosmicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  public enabled = false;
  public volume = 0.7;
  private droneStarted = false;
  private noiseBuffer: AudioBuffer | null = null;

  constructor(defaultVolume = 0.7) {
    this.volume = defaultVolume;
  }

  public init(): boolean {
    if (this.ctx) return true;
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return false;

      this.ctx = new AudioContextClass();

      // Master Gain with gentle limiter to prevent clipping during supernova peaks
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -2;
      limiter.knee.value = 8;
      limiter.ratio.value = 10;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.25;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
      this.masterGain.connect(limiter);
      limiter.connect(this.ctx.destination);

      // Ambient Space Drone Gain
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.ambientGain.connect(this.masterGain);

      // SFX Gain
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.88, this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);

      // Pre-generate reusable pink-ish noise buffer
      const bufferSize = this.ctx.sampleRate * 4;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        output[i] = (b0 + b1 + b2) * 0.18;
      }

      this.createAmbientSpaceDrone();
      return true;
    } catch {
      return false;
    }
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public toggle(): boolean {
    if (!this.ctx) {
      const initialized = this.init();
      if (!initialized) return false;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.enabled = !this.enabled;
    if (this.ctx && this.ambientGain) {
      const targetGain = this.enabled ? 0.38 : 0.0001;
      this.ambientGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.25);
    }
    return this.enabled;
  }

  /**
   * Lush Binaural Space Pad - Sub fundamental + detuned fifth chord + slow LFO sweep + solar wind
   */
  private createAmbientSpaceDrone(): void {
    if (!this.ctx || !this.ambientGain || this.droneStarted) return;
    this.droneStarted = true;
    const now = this.ctx.currentTime;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(195, now);
    filter.Q.setValueAtTime(3.2, now);

    const padGain = this.ctx.createGain();
    padGain.gain.setValueAtTime(0.45, now);
    filter.connect(padGain);
    padGain.connect(this.ambientGain);

    // Slow breathing LFO
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.065, now);
    lfoGain.gain.setValueAtTime(75, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    // Rich cosmic A-sus2 / fifth pad voices
    const voices: Array<{ freq: number; type: OscillatorType; gain: number; pan?: number }> = [
      { freq: 41.2, type: 'sine', gain: 0.42 },             // Sub E1
      { freq: 55.0, type: 'sawtooth', gain: 0.12, pan: -0.6 }, // A1 left
      { freq: 55.38, type: 'sawtooth', gain: 0.12, pan: 0.6 }, // A1 right detuned
      { freq: 82.41, type: 'triangle', gain: 0.14, pan: -0.35 }, // E2 fifth
      { freq: 123.47, type: 'sine', gain: 0.08, pan: 0.4 }     // B2 airy shimmer
    ];

    for (const v of voices) {
      const osc = this.ctx.createOscillator();
      const vg = this.ctx.createGain();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.freq, now);
      vg.gain.setValueAtTime(v.gain, now);
      osc.connect(vg);
      if (v.pan !== undefined && typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(v.pan, now);
        vg.connect(panner);
        panner.connect(filter);
      } else {
        vg.connect(filter);
      }
      osc.start();
    }

    // Filtered cosmic solar wind layer
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;

      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.setValueAtTime(290, now);
      nf.Q.setValueAtTime(1.8, now);

      const nLfo = this.ctx.createOscillator();
      const nLfoG = this.ctx.createGain();
      nLfo.type = 'sine';
      nLfo.frequency.setValueAtTime(0.045, now);
      nLfoG.gain.setValueAtTime(140, now);
      nLfo.connect(nLfoG);
      nLfoG.connect(nf.frequency);

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);

      noise.connect(nf);
      nf.connect(ng);
      ng.connect(this.ambientGain);
      noise.start();
      nLfo.start();
    }
  }

  public playHoloClick(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(780, now);
    osc1.frequency.exponentialRampToValueAtTime(1620, now + 0.045);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1560, now);
    osc2.frequency.exponentialRampToValueAtTime(3120, now + 0.045);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.06);
    osc2.stop(now + 0.06);
  }

  /**
   * Smooth breathy camera transition & focus whoosh
   */
  public playWhoosh(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.56);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(220, now);
      bp.frequency.exponentialRampToValueAtTime(1400, now + 0.24);
      bp.frequency.exponentialRampToValueAtTime(260, now + 0.58);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.24, now + 0.2);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      n.start(now);
      n.stop(now + 0.6);
    }
  }

  public playWarningPulse(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.linearRampToValueAtTime(580, now + 0.2);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(145, now);
    osc2.frequency.linearRampToValueAtTime(290, now + 0.2);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.3);
    osc2.stop(now + 0.3);
  }

  /**
   * Layered Supernova Tension Riser (sub swell + detuned harmonic rise + rushing noise)
   */
  public playSupernovaRiser(duration = 4.2): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + duration);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(110, now);
    osc2.frequency.exponentialRampToValueAtTime(1040, now + duration);

    filter.type = 'lowpass';
    filter.Q.value = 3.5;
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(3600, now + duration);

    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.36, now + duration);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.18);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration + 0.2);
    osc2.stop(now + duration + 0.2);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      n.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.0;
      bp.frequency.setValueAtTime(180, now);
      bp.frequency.exponentialRampToValueAtTime(2800, now + duration);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.01, now);
      ng.gain.exponentialRampToValueAtTime(0.45, now + duration);
      ng.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.2);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      n.start(now);
      n.stop(now + duration + 0.22);
    }
  }

  /**
   * Colossal Nuclear Supernova Detonation (Seismic sub drop, multi-band shockwave, shimmering tail)
   */
  public playSupernovaExplosion(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Layer 1: Seismic Sub-Bass drop (160Hz -> 22Hz)
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 3.4);
    subGain.gain.setValueAtTime(0.85, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.2);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 4.3);

    // Layer 2: Multi-band shockwave roar
    const bufferSize = this.ctx.sampleRate * 4.2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.85));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(1850, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 3.6);
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.72, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 4.2);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 4.3);

    // Layer 3: Shimmering plasma echo chord
    [1320, 1760, 2200].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const c = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      c.type = 'sine';
      c.frequency.setValueAtTime(freq, now + 0.12 + idx * 0.08);
      c.frequency.exponentialRampToValueAtTime(freq * 0.24, now + 2.9);
      cg.gain.setValueAtTime(0.09, now + 0.12 + idx * 0.08);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
      c.connect(cg);
      cg.connect(this.sfxGain);
      c.start(now + 0.12 + idx * 0.08);
      c.stop(now + 3.1);
    });
  }

  /**
   * Gravitational Collapse & Black Hole Suction Sweep
   */
  public playBlackHoleCollapse(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 4.5);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(180, now);
    osc2.frequency.exponentialRampToValueAtTime(24, now + 4.5);

    filter.type = 'lowpass';
    filter.Q.value = 5.0;
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + 4.5);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.linearRampToValueAtTime(0.38, now + 1.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 4.8);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 4.9);
    osc2.stop(now + 4.9);
  }

  /**
   * Big Bounce Genesis Explosion + Warm Harmonic Bloom Chord
   */
  public playBigBounce(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    this.playSupernovaExplosion();

    // Warm radiant D-major9 cosmic genesis swell
    const chord = [146.83, 220.0, 293.66, 369.99, 440.0, 587.33];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.15);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now + 0.15);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 2.2);
      g.gain.setValueAtTime(0.001, now + 0.15);
      g.gain.linearRampToValueAtTime(0.075, now + 1.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + 5.2);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + 0.15);
      osc.stop(now + 5.3);
    });
  }

  /**
   * Delicate crystalline chime when each planet materializes during reconstruction
   */
  public playReconstructionChime(stepIndex: number): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const scale = [293.66, 329.63, 369.99, 440.0, 554.37, 587.33, 659.25, 739.99, 880.0];
    const freq = scale[stepIndex % scale.length];

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.9);
  }
}
