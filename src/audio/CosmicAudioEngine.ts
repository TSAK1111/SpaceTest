/**
 * CosmicAudioEngine - Studio-Grade Procedural Web Audio API Engine
 * Zero external audio files. 100% synthesized in real time:
 * - Procedural stereo cosmic hall ConvolverNode reverb (velvet damped decay)
 * - Lush evolving binaural space pad (detuned triangle/sine choir + distant shimmer + stereo wind)
 * - Refined matte-glass UI taps & stereo breathy camera whooshes
 * - Pre-cached seamless Supernova detonation, Black Hole collapse, Big Bounce genesis chord,
 *   and crystalline reconstruction bells swimming in deep-space reverb.
 */

import { EarthAmbientAudio, type EarthAmbientState } from './earthAmbientAudio';
import { EarthScooterAudio, type EarthScooterSoundState } from './earthScooterAudio';

export type SurfaceFootstepKind = 'rock' | 'sand' | 'ice' | 'soft' | 'plasma' | 'grass' | 'water' | 'gravel' | 'wood' | 'mud' | 'snow' | 'wetGrass' | 'wetGravel';
export function footstepTimbre(kind: SurfaceFootstepKind) {
  switch (kind) {
    case 'snow': return { heel:64, frequency:1560, variation:550, q:.92, noiseGain:.82, decay:.185, type:'bandpass' as BiquadFilterType };
    case 'wetGrass': return { heel:69, frequency:1130, variation:520, q:.63, noiseGain:.76, decay:.185, type:'bandpass' as BiquadFilterType };
    case 'wetGravel': return { heel:83, frequency:1050, variation:650, q:.79, noiseGain:.86, decay:.155, type:'bandpass' as BiquadFilterType };
    case 'wood': return { heel:104, frequency:560, variation:270, q:2.3, noiseGain:0.42, decay:0.10, type:'bandpass' as BiquadFilterType };
    case 'mud': return { heel:66, frequency:510, variation:380, q:.55, noiseGain:0.80, decay:0.20, type:'bandpass' as BiquadFilterType };
    case 'grass': return { heel:76, frequency:1800, variation:850, q:0.8, noiseGain:0.65, decay:0.145, type:'bandpass' as BiquadFilterType };
    case 'water': return { heel:105, frequency:900, variation:750, q:0.55, noiseGain:0.92, decay:0.24, type:'bandpass' as BiquadFilterType };
    case 'gravel': return { heel:94, frequency:1450, variation:850, q:1.05, noiseGain:0.85, decay:0.115, type:'bandpass' as BiquadFilterType };
    case 'ice': return { heel:118, frequency:2400, variation:600, q:0.9, noiseGain:0.72, decay:0.075, type:'highpass' as BiquadFilterType };
    case 'sand': return { heel:88, frequency:760, variation:240, q:1.6, noiseGain:0.72, decay:0.11, type:'bandpass' as BiquadFilterType };
    case 'plasma': return { heel:76, frequency:420, variation:140, q:1.6, noiseGain:0.72, decay:0.075, type:'bandpass' as BiquadFilterType };
    case 'soft': return { heel:68, frequency:300, variation:90, q:1.6, noiseGain:0.45, decay:0.075, type:'bandpass' as BiquadFilterType };
    default: return { heel:88, frequency:1180, variation:380, q:1.6, noiseGain:0.72, decay:0.075, type:'bandpass' as BiquadFilterType };
  }
}

export class CosmicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  public enabled = false;
  public volume = 0.7;
  private droneStarted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private explosionNoiseBuffer: AudioBuffer | null = null;
  private cataclysmVoices = new Map<AudioScheduledSourceNode, GainNode>();
  private earthAmbient:EarthAmbientAudio|null=null;
  private earthAmbientActive=false;
  private earthAmbientVolume=1;
  private earthScooter:EarthScooterAudio|null=null;

  constructor(defaultVolume = 0.7) {
    this.volume = defaultVolume;
  }

  /**
   * Generates a silky, exponentially decaying stereo impulse response
   * with progressive high-frequency damping for an authentic vast space hall.
   */
  private createSpaceImpulseBuffer(ctx: AudioContext, duration = 3.6, decay = 2.6): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const buffer = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft onset avoids harsh slapback; smooth tail mimics infinite deep space
        const env = Math.min(1, i / (rate * 0.035)) * Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Progressive low-pass damping so tail grows warmer and velvety
        const damp = 0.14 + (1 - t) * 0.34;
        lp = lp + (white - lp) * damp;
        data[i] = lp * env * 0.72;
      }
    }
    return buffer;
  }

  public init(): boolean {
    if (this.ctx) return true;
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return false;

      this.ctx = new AudioContextClass();
      const now = this.ctx.currentTime;

      // Sub-sonic cleanup highpass prevents muddy rumble on headphones/speakers
      const dcCut = this.ctx.createBiquadFilter();
      dcCut.type = 'highpass';
      dcCut.frequency.setValueAtTime(26, now);
      dcCut.Q.setValueAtTime(0.7, now);

      // Gentle musical mastering compressor / limiter
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -5.5;
      limiter.knee.value = 12;
      limiter.ratio.value = 6.5;
      limiter.attack.value = 0.008;
      limiter.release.value = 0.22;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, now);
      this.masterGain.connect(dcCut);
      dcCut.connect(limiter);
      limiter.connect(this.ctx.destination);

      // Shared stereo cosmic reverb bus
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createSpaceImpulseBuffer(this.ctx, 3.6, 2.6);

      const reverbTone = this.ctx.createBiquadFilter();
      reverbTone.type = 'lowpass';
      reverbTone.frequency.setValueAtTime(2800, now);

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.setValueAtTime(0.46, now);

      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(reverbTone);
      reverbTone.connect(this.masterGain);

      // Ambient Space Drone Gain (softly smoothed on toggle)
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.setValueAtTime(0.0001, now);
      this.ambientGain.connect(this.masterGain);
      const ambientVerb = this.ctx.createGain();
      ambientVerb.gain.setValueAtTime(0.55, now);
      this.ambientGain.connect(ambientVerb);
      ambientVerb.connect(this.reverbSend);

      // SFX Gain (dry focus + subtle deep-space air)
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.84, now);
      this.sfxGain.connect(this.masterGain);
      const sfxVerb = this.ctx.createGain();
      sfxVerb.gain.setValueAtTime(0.32, now);
      this.sfxGain.connect(sfxVerb);
      sfxVerb.connect(this.reverbSend);

      // Pre-generate reusable stereo pink-ish noise buffer (for solar wind & whooshes)
      const bufferSize = this.ctx.sampleRate * 4;
      this.noiseBuffer = this.ctx.createBuffer(2, bufferSize, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const output = this.noiseBuffer.getChannelData(ch);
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
      }

      // Pre-cache stereo explosion roar buffer (zero allocation glitch during detonation)
      const expSize = Math.floor(this.ctx.sampleRate * 4.4);
      this.explosionNoiseBuffer = this.ctx.createBuffer(2, expSize, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = this.explosionNoiseBuffer.getChannelData(ch);
        let brown = 0;
        for (let i = 0; i < expSize; i++) {
          const env = Math.exp(-i / (this.ctx.sampleRate * 1.05));
          const white = Math.random() * 2 - 1;
          brown = (brown + 0.06 * white) / 1.06;
          data[i] = (brown * 2.4 + white * 0.28) * env;
        }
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
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.06);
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
    if (!this.enabled) {this.stopCataclysmAudio();this.updateEarthWeatherAudio(null);this.updateEarthScooterAudio(null);}
    if (this.ctx && this.ambientGain) {
      const targetGain = this.enabled && !this.earthAmbientActive ? 0.36 : 0.0001;
      this.ambientGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.32);
    }
    return this.enabled;
  }

  /**
   * Lush Evolving Binaural Space Pad
   * Warm triangle/sine harmonic choir + subtle maj7 shimmer + stereo solar wind
   */
  private createAmbientSpaceDrone(): void {
    if (!this.ctx || !this.ambientGain || this.droneStarted) return;
    this.droneStarted = true;
    const now = this.ctx.currentTime;

    // Gentle 2-stage warm lowpass (silky, zero harsh buzz or resonance spikes)
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.setValueAtTime(1.1, now);

    const filter2 = this.ctx.createBiquadFilter();
    filter2.type = 'lowpass';
    filter2.frequency.setValueAtTime(420, now);
    filter2.Q.setValueAtTime(0.7, now);

    const padGain = this.ctx.createGain();
    padGain.gain.setValueAtTime(0.46, now);

    filter.connect(filter2);
    filter2.connect(padGain);
    padGain.connect(this.ambientGain);

    // Slow breathing filter drift LFO
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.048, now);
    lfoGain.gain.setValueAtTime(95, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    // Rich cosmic A-maj9 / suspended pad voicing with wide stereo spread
    const voices: Array<{ freq: number; type: OscillatorType; gain: number; pan?: number; vibrato?: number }> = [
      { freq: 41.2, type: 'sine', gain: 0.36 },                         // Deep sub E1
      { freq: 55.0, type: 'triangle', gain: 0.16, pan: -0.62, vibrato: 0.18 }, // A1 left warm
      { freq: 55.28, type: 'triangle', gain: 0.16, pan: 0.62, vibrato: 0.22 }, // A1 right detuned
      { freq: 82.41, type: 'sine', gain: 0.17, pan: -0.35 },            // E2 fifth
      { freq: 110.0, type: 'sine', gain: 0.10, pan: 0.32 },             // A2 octave
      { freq: 123.47, type: 'sine', gain: 0.085, pan: -0.52 },          // B2 sus2 halo
      { freq: 164.81, type: 'sine', gain: 0.055, pan: 0.55 }            // E3 airy shimmer
    ];

    for (const v of voices) {
      const osc = this.ctx.createOscillator();
      const vg = this.ctx.createGain();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.freq, now);
      vg.gain.setValueAtTime(v.gain, now);

      if (v.vibrato) {
        const vlfo = this.ctx.createOscillator();
        const vgain = this.ctx.createGain();
        vlfo.type = 'sine';
        vlfo.frequency.setValueAtTime(0.09 + Math.random() * 0.05, now);
        vgain.gain.setValueAtTime(v.vibrato, now);
        vlfo.connect(vgain);
        vgain.connect(osc.frequency);
        vlfo.start();
      }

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

    // Ultra-delicate high-register crystalline shimmer breathing over a 20s cycle
    const shimmerGain = this.ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.012, now);
    const shimmerLfo = this.ctx.createOscillator();
    const shimmerLfoG = this.ctx.createGain();
    shimmerLfo.type = 'sine';
    shimmerLfo.frequency.setValueAtTime(0.05, now);
    shimmerLfoG.gain.setValueAtTime(0.012, now);
    shimmerLfo.connect(shimmerLfoG);
    shimmerLfoG.connect(shimmerGain.gain);
    shimmerLfo.start();
    shimmerGain.connect(this.ambientGain);

    [246.94, 329.63].forEach((freq, idx) => {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, now);
      if (typeof this.ctx.createStereoPanner === 'function') {
        const p = this.ctx.createStereoPanner();
        p.pan.setValueAtTime(idx === 0 ? -0.72 : 0.72, now);
        o.connect(p);
        p.connect(shimmerGain);
      } else {
        o.connect(shimmerGain);
      }
      o.start();
    });

    // Filtered stereo cosmic solar wind layer
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;

      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.setValueAtTime(260, now);
      nf.Q.setValueAtTime(1.25, now);

      const nLfo = this.ctx.createOscillator();
      const nLfoG = this.ctx.createGain();
      nLfo.type = 'sine';
      nLfo.frequency.setValueAtTime(0.036, now);
      nLfoG.gain.setValueAtTime(135, now);
      nLfo.connect(nLfoG);
      nLfoG.connect(nf.frequency);

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);

      noise.connect(nf);
      nf.connect(ng);
      ng.connect(this.ambientGain);
      noise.start();
      nLfo.start();
    }
  }

  /**
   * Refined matte-glass UI tap (warm, tactile, never shrill or fatiguing)
   */
  public playHoloClick(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscSoft = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.032);

    oscSoft.type = 'triangle';
    oscSoft.frequency.setValueAtTime(1040, now);
    oscSoft.frequency.exponentialRampToValueAtTime(1380, now + 0.025);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

    osc.connect(filter);
    oscSoft.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    oscSoft.start(now);
    osc.stop(now + 0.065);
    oscSoft.stop(now + 0.065);
  }

  /**
   * Smooth weightless stereo camera transition whoosh
   */
  public playWhoosh(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.26);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.68);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.75);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.25;
      bp.frequency.setValueAtTime(190, now);
      bp.frequency.exponentialRampToValueAtTime(1150, now + 0.26);
      bp.frequency.exponentialRampToValueAtTime(210, now + 0.70);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.19, now + 0.22);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      n.start(now);
      n.stop(now + 0.75);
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
    osc.frequency.linearRampToValueAtTime(560, now + 0.22);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(145, now);
    osc2.frequency.linearRampToValueAtTime(280, now + 0.22);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.32);
    osc2.stop(now + 0.32);
  }

  /** Cutscene-only audio is explicitly cancellable so skipping does not leave
   * impact, rising noise or reconstruction tones running behind the game. */
  private registerCataclysmVoice(source: AudioScheduledSourceNode, gain: GainNode): void {
    this.cataclysmVoices.set(source, gain);
    source.addEventListener('ended', () => {
      this.cataclysmVoices.delete(source);
      try { source.disconnect(); } catch { /* already disconnected */ }
      if (![...this.cataclysmVoices.values()].includes(gain)) {
        try { gain.disconnect(); } catch { /* already disconnected */ }
      }
    }, { once: true });
  }

  public stopCataclysmAudio(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const gains = new Set(this.cataclysmVoices.values());
    for (const gain of gains) {
      try {
        gain.gain.cancelAndHoldAtTime(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.012);
      } catch {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.012);
      }
    }
    for (const source of this.cataclysmVoices.keys()) {
      try { source.stop(now + 0.08); } catch { /* source has already ended */ }
    }
    this.cataclysmVoices.clear();
  }

  /** Low filtered turbulence for fictional ejecta, not a reproduction of
   * real sound in vacuum. Volume follows the existing SFX and master controls. */
  public playExpansionRumble(duration = 5): void {
    if (!this.enabled || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const seconds = Math.max(0.4, Math.min(12, Number.isFinite(duration) ? duration : 5));
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(720, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.23, now + Math.min(0.45, seconds / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    this.registerCataclysmVoice(noise, gain);
    noise.start(now);
    noise.stop(now + seconds + 0.05);
  }

  /**
   * Layered Supernova Tension Riser (sub swell + detuned harmonic rise + rushing stereo noise)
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
    osc.frequency.exponentialRampToValueAtTime(480, now + duration);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(110, now);
    osc2.frequency.exponentialRampToValueAtTime(960, now + duration);

    filter.type = 'lowpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + duration);

    gain.gain.setValueAtTime(0.02, now);
    gain.gain.exponentialRampToValueAtTime(0.32, now + duration);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.22);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    this.registerCataclysmVoice(osc, gain);
    this.registerCataclysmVoice(osc2, gain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration + 0.25);
    osc2.stop(now + duration + 0.25);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      n.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(180, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + duration);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.01, now);
      ng.gain.exponentialRampToValueAtTime(0.38, now + duration);
      ng.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.22);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      this.registerCataclysmVoice(n, ng);
      n.start(now);
      n.stop(now + duration + 0.25);
    }
  }

  /**
   * Colossal Nuclear Supernova Detonation (pre-cached stereo shockwave, seismic sub drop, plasma echo)
   */
  public playSupernovaExplosion(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Layer 1: Seismic Sub-Bass drop (155Hz -> 22Hz)
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(155, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 3.5);
    subGain.gain.setValueAtTime(0.82, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.3);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    this.registerCataclysmVoice(sub, subGain);
    sub.start(now);
    sub.stop(now + 4.4);

    // Layer 2: Pre-cached stereo warm shockwave roar
    if (this.explosionNoiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.explosionNoiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 1.1;
      filter.frequency.setValueAtTime(1950, now);
      filter.frequency.exponentialRampToValueAtTime(68, now + 3.8);
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.66, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 4.3);
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.sfxGain);
      this.registerCataclysmVoice(noise, noiseGain);
      noise.start(now);
      noise.stop(now + 4.4);
    }

    // Layer 3: Stereo shimmering plasma echo chord sent deep into cosmic reverb
    [1320, 1760, 2200].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const c = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      c.type = 'sine';
      c.frequency.setValueAtTime(freq, now + 0.12 + idx * 0.09);
      c.frequency.exponentialRampToValueAtTime(freq * 0.25, now + 3.1);
      cg.gain.setValueAtTime(0.07, now + 0.12 + idx * 0.09);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 3.2);
      c.connect(cg);
      if (typeof this.ctx.createStereoPanner === 'function') {
        const p = this.ctx.createStereoPanner();
        p.pan.setValueAtTime(idx === 0 ? -0.55 : idx === 2 ? 0.55 : 0, now);
        cg.connect(p);
        p.connect(this.reverbSend || this.sfxGain);
      } else {
        cg.connect(this.sfxGain);
      }
      this.registerCataclysmVoice(c, cg);
      c.start(now + 0.12 + idx * 0.09);
      c.stop(now + 3.3);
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
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 4.5);

    gain.gain.setValueAtTime(0.04, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 1.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 4.8);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    this.registerCataclysmVoice(osc, gain);
    this.registerCataclysmVoice(osc2, gain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 4.9);
    osc2.stop(now + 4.9);
  }

  /**
   * Big Bounce Genesis Explosion + Warm Harmonic Bloom Chord in Reverb
   */
  public playBigBounce(): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    this.playSupernovaExplosion();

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
      filter.frequency.exponentialRampToValueAtTime(2600, now + 2.4);
      g.gain.setValueAtTime(0.001, now + 0.15);
      g.gain.linearRampToValueAtTime(0.068, now + 1.15);
      g.gain.exponentialRampToValueAtTime(0.001, now + 5.5);
      osc.connect(filter);
      filter.connect(g);
      if (typeof this.ctx.createStereoPanner === 'function') {
        const p = this.ctx.createStereoPanner();
        p.pan.setValueAtTime((i / (chord.length - 1)) * 1.2 - 0.6, now);
        g.connect(p);
        p.connect(this.reverbSend || this.sfxGain);
      } else {
        g.connect(this.sfxGain);
      }
      this.registerCataclysmVoice(osc, g);
      osc.start(now + 0.15);
      osc.stop(now + 5.6);
    });
  }

  /**
   * Warm crystalline bell chime when each planet materializes during reconstruction
   */
  public playReconstructionChime(stepIndex: number): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const scale = [293.66, 329.63, 369.99, 440.0, 554.37, 587.33, 659.25, 739.99, 880.0];
    const freq = scale[stepIndex % scale.length];

    const osc = this.ctx.createOscillator();
    const over = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    over.type = 'sine';
    over.frequency.setValueAtTime(freq * 2, now);

    const overG = this.ctx.createGain();
    overG.gain.setValueAtTime(0.28, now);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 1.05);

    osc.connect(g);
    over.connect(overG);
    overG.connect(g);
    g.connect(this.sfxGain);

    this.registerCataclysmVoice(osc, g);
    this.registerCataclysmVoice(over, g);
    osc.start(now);
    over.start(now);
    osc.stop(now + 1.15);
    over.stop(now + 1.15);
  }

  /**
   * Subtle procedural planetary footstep (rock, sand/regolith, ice, cloud-deck soft, plasma boot)
   */
  public playFootstep(
    kind: SurfaceFootstepKind,
    sprint = false
  ): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const vol = sprint ? 0.085 : 0.055;

    // Low-end boot heel thud
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    const timbre = footstepTimbre(kind);
    const baseF = timbre.heel;
    thud.frequency.setValueAtTime(baseF * (0.94 + Math.random() * 0.14), now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.07);
    tg.gain.setValueAtTime(0.001, now);
    tg.gain.linearRampToValueAtTime(vol * 0.9, now + 0.006);
    tg.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
    thud.connect(tg);
    tg.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.095);
    thud.addEventListener('ended', () => { thud.disconnect(); tg.disconnect(); }, {once:true});

    // Surface crunch / grit texture
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const length = timbre.decay + 0.035;
      const startOff = Math.random() * Math.max(0, this.noiseBuffer.duration - length);
      const bp = this.ctx.createBiquadFilter();
      bp.type = timbre.type;
      bp.frequency.setValueAtTime(timbre.frequency + Math.random() * timbre.variation, now);
      bp.Q.setValueAtTime(timbre.q, now);
      if (kind === 'grass' || kind === 'water' || kind === 'mud' || kind === 'snow' || kind === 'wetGrass' || kind === 'wetGravel') {
        bp.frequency.exponentialRampToValueAtTime(timbre.frequency * 0.65, now + timbre.decay);
      }
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(vol * timbre.noiseGain, now + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + timbre.decay);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      n.addEventListener('ended', () => { n.disconnect(); bp.disconnect(); ng.disconnect(); }, {once:true});
      n.start(now, startOff, length);
    }
  }

  /** Small tactile interactions: no space hall reverb in the terrestrial world. */
  private earthInteractionNoise(kind:'food'|'water'|'tool'|'sample'|'rest'|'denied', use=false):void {
    if(!this.enabled||!this.ctx||!this.masterGain||!this.noiseBuffer)return;
    const ctx=this.ctx, now=ctx.currentTime;
    const settings={
      food:{hz:1850,q:.7,decay:.20,volume:.13,heel:0},
      water:{hz:850,q:.8,decay:.30,volume:.18,heel:100},
      tool:{hz:2400,q:2.1,decay:.10,volume:.11,heel:280},
      sample:{hz:1200,q:.9,decay:.15,volume:.13,heel:130},
      rest:{hz:430,q:.5,decay:.45,volume:.10,heel:0},
      denied:{hz:145,q:1.2,decay:.12,volume:.045,heel:95},
    }[kind];
    const pulseCount=use&&(kind==='food'||kind==='water')?3:1;
    for(let i=0;i<pulseCount;i++){
      const time=now+i*(kind==='water'?.16:.12),duration=settings.decay;
      const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      src.buffer=this.noiseBuffer;filter.type='bandpass';filter.Q.value=settings.q;
      filter.frequency.setValueAtTime(settings.hz*(.9+Math.random()*.24),time);
      filter.frequency.exponentialRampToValueAtTime(settings.hz*.52,time+duration);
      gain.gain.setValueAtTime(.0001,time);gain.gain.linearRampToValueAtTime(settings.volume,time+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
      src.connect(filter).connect(gain).connect(this.masterGain);
      src.start(time,Math.random()*2,duration+.01);
      src.addEventListener('ended',()=>{src.disconnect();filter.disconnect();gain.disconnect();},{once:true});
      if(settings.heel){
        const bump=ctx.createOscillator(),bg=ctx.createGain();
        bump.type='sine';bump.frequency.setValueAtTime(settings.heel,time);
        bump.frequency.exponentialRampToValueAtTime(settings.heel*.6,time+.09);
        bg.gain.setValueAtTime(.0001,time);bg.gain.linearRampToValueAtTime(.035,time+.005);
        bg.gain.exponentialRampToValueAtTime(.0001,time+.11);
        bump.connect(bg).connect(this.masterGain);bump.start(time);bump.stop(time+.12);
        bump.addEventListener('ended',()=>{bump.disconnect();bg.disconnect();},{once:true});
      }
    }
  }

  public playEarthPickup(kind:'food'|'water'|'tool'|'sample'):void {this.earthInteractionNoise(kind);}
  public playEarthUse(kind:'food'|'water'|'tool'|'rest'):void {this.earthInteractionNoise(kind,true);}
  public playEarthDenied():void {this.earthInteractionNoise('denied');}

  /** Ambient controls are independent of the music player and retain user gesture gating. */
  public setEarthAmbientVolume(value:number):void {
    this.earthAmbientVolume=Number.isFinite(value)?Math.max(0,Math.min(1,value)):1;
    this.earthAmbient?.setVolume(this.earthAmbientVolume);
  }

  public updateEarthWeatherAudio(weather:EarthAmbientState|null):void {
    if(!this.ctx||!this.masterGain)return;
    const now=this.ctx.currentTime;
    if(!weather||!this.enabled){
      if(this.earthAmbientActive){
        this.earthAmbient?.stop();
        this.ambientGain?.gain.setTargetAtTime(this.enabled?.36:.0001,now,.25);
      }
      this.earthAmbientActive=false;
      return;
    }
    if(!this.earthAmbient){
      this.earthAmbient=new EarthAmbientAudio(this.ctx,this.masterGain);
      this.earthAmbient.setVolume(this.earthAmbientVolume);
    }
    if(!this.earthAmbientActive)this.ambientGain?.gain.setTargetAtTime(0,now,.32);
    this.earthAmbientActive=true;
    this.earthAmbient.update(weather);
  }

  public updateEarthScooterAudio(state:EarthScooterSoundState|null):void {
    if(!state?.occupied||!this.enabled){this.earthScooter?.stop();return;}
    if(!this.ctx||!this.masterGain||!this.noiseBuffer)return;
    this.earthScooter??=new EarthScooterAudio(this.ctx,this.masterGain,this.noiseBuffer);
    this.earthScooter.update(state);
  }

  public dispose():void {
    this.stopCataclysmAudio();
    this.earthAmbient?.dispose();
    this.earthScooter?.stop();this.earthScooter=null;
    this.earthAmbient=null;this.earthAmbientActive=false;
    this.enabled=false;this.droneStarted=false;
    const ctx=this.ctx;
    this.ctx=null;this.masterGain=null;this.ambientGain=null;this.sfxGain=null;
    this.reverbNode=null;this.reverbSend=null;this.noiseBuffer=null;this.explosionNoiseBuffer=null;
    if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{});
  }

  /**
   * Weighted landing thump scaled by vertical impact velocity
   */
  public playJumpLand(
    intensity: number,
    kind: SurfaceFootstepKind
  ): void {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const clamped = Math.min(1.0, Math.max(0.2, intensity));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11 * clamped, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
    this.playFootstep(kind, clamped > 0.55);
  }
}
