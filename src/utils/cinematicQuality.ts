/** A cinema-only render budget. Exploration graphics preferences are never mutated. */
import { qualityPixelRatio, type GraphicsQuality } from './renderQuality';

export type CinematicQuality = 'ADAPTIVE' | 'STUDIO' | 'FIDELITY';
export const DEFAULT_CINEMATIC_QUALITY: CinematicQuality = 'STUDIO';

interface CinemaPreset {
  /** Allow supersampling even on a standard-density display. */
  preferredRatio: number;
  maxRatio: number;
  pixelBudget: number;
  bloomSizeScale: number;
  targetFps: number;
  minScale: number;
  adaptive: boolean;
}

const PRESETS: Readonly<Record<CinematicQuality, CinemaPreset>> = {
  ADAPTIVE: { preferredRatio: 1.35, maxRatio: 1.75, pixelBudget: 5_200_000, bloomSizeScale: 1.0, targetFps: 30, minScale: 0.65, adaptive: true },
  STUDIO: { preferredRatio: 2.0, maxRatio: 2.5, pixelBudget: 8_300_000, bloomSizeScale: 1.25, targetFps: 24, minScale: 0.60, adaptive: true },
  FIDELITY: { preferredRatio: 2.5, maxRatio: 3.0, pixelBudget: 12_000_000, bloomSizeScale: 1.5, targetFps: 24, minScale: 1, adaptive: false },
};

export interface CinematicDevice {
  width: number;
  height: number;
  dpr: number;
  software?: boolean;
  mobile?: boolean;
  maxTextureSize?: number;
  maxRenderbufferSize?: number;
  /** Optional device-memory hint in GB; unknown memory isn't treated as low-end hardware. */
  memoryGB?: number;
}

export interface CinematicRenderProfile {
  ratio: number;
  /** Expected physical framebuffer dimensions. Report renderer drawing-buffer dimensions when available. */
  width: number;
  height: number;
  pixelCount: number;
  /** UnrealBloomPass halves its input dimensions; this scales that input independently. */
  bloomSizeScale: number;
  antialias: boolean;
  targetMs: number;
  adaptive: boolean;
  minScale: number;
  constrained: boolean;
}

const positive = (value: number | undefined, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function getCinematicQualityProfile(
  quality: CinematicQuality,
  device: CinematicDevice,
  scale = 1,
): CinematicRenderProfile {
  const p = PRESETS[quality] ?? PRESETS[DEFAULT_CINEMATIC_QUALITY];
  const cssWidth = Math.max(1, Math.floor(positive(device.width, 1)));
  const cssHeight = Math.max(1, Math.floor(positive(device.height, 1)));
  const maxSide = Math.max(1, Math.min(positive(device.maxTextureSize, 4096), positive(device.maxRenderbufferSize, 4096)));
  const lowMemory = positive(device.memoryGB, 8) <= 4;
  const limited = !!device.mobile || lowMemory;
  let maxRatio = p.maxRatio;
  let preferredRatio = p.preferredRatio;
  let budget = p.pixelBudget;
  let bloomSizeScale = p.bloomSizeScale;
  let minScale = p.minScale;
  let adaptive = p.adaptive;
  let targetMs = 1000 / p.targetFps;

  if (limited) {
    maxRatio = Math.min(maxRatio, 1.6);
    preferredRatio = Math.min(preferredRatio, 1.3);
    budget = Math.min(budget, quality === 'ADAPTIVE' ? 1_800_000 : 2_600_000);
    bloomSizeScale = Math.min(bloomSizeScale, 1);
    // Mobile or low-memory hardware should be able to recover even in fidelity mode.
    minScale = Math.min(minScale, 0.6);
    adaptive = true;
    targetMs = 1000 / 24;
  }

  if (device.software) {
    maxRatio = 0.85;
    preferredRatio = 0.85;
    budget = 650_000;
    bloomSizeScale = 0.65;
    adaptive = false;
    minScale = 1;
    targetMs = 1000 / 15;
  }

  const wantedRatio = Math.min(maxRatio, Math.max(preferredRatio, positive(device.dpr, 1)));
  const baseRatio = Math.min(wantedRatio, Math.sqrt(budget / (cssWidth * cssHeight)), maxSide / Math.max(cssWidth, cssHeight));
  const safeScale = adaptive ? clamp(positive(scale, 1), minScale, 1) : 1;
  // Never impose a minimum DPR that would bypass physical pixel or GL dimension limits.
  const ratio = baseRatio * safeScale;
  const width = Math.max(1, Math.floor(cssWidth * ratio));
  const height = Math.max(1, Math.floor(cssHeight * ratio));
  // Bloom's largest target is half its scaled input; honor the underlying GL limit as well.
  bloomSizeScale = Math.min(bloomSizeScale, maxSide * 2 / Math.max(width, height));
  return {
    ratio, width, height, pixelCount: width * height, bloomSizeScale,
    antialias: !device.software,
    targetMs, adaptive, minScale,
    constrained: !!device.software || limited || baseRatio < wantedRatio - 0.001,
  };
}

/**
 * Hysteresis for cinema. Call with rolling frame averages, not individual frame timings;
 * small quality steps avoid noticeable changes in sharpness between shots.
 */
export function nextCinematicAdaptiveScale(scale: number, frameMs: number, targetMs: number, minScale = 0.6): number {
  const floor = clamp(positive(minScale, 0.6), 0.35, 1);
  const current = clamp(positive(scale, 1), floor, 1);
  if (!Number.isFinite(frameMs) || frameMs <= 0 || !Number.isFinite(targetMs) || targetMs <= 0) return current;
  if (frameMs > targetMs * 1.85) return Math.max(floor, Math.round((current - 0.12) * 100) / 100);
  if (frameMs > targetMs * 1.18) return Math.max(floor, Math.round((current - 0.07) * 100) / 100);
  if (frameMs < targetMs * 0.74) return Math.min(1, Math.round((current + 0.03) * 100) / 100);
  return current;
}

/**
 * Stateless mode selection keeps the exploration scale and preference intact across
 * cinematic entry/exit. The caller stores adaptive scales independently.
 */
export function getModeRenderRatio(
  cinema: boolean,
  quality: GraphicsQuality,
  explorationScale: number,
  cinemaQuality: CinematicQuality,
  cinemaScale: number,
  device: CinematicDevice,
): number {
  if (cinema) return getCinematicQualityProfile(cinemaQuality, device, cinemaScale).ratio;
  return qualityPixelRatio(quality, device.dpr, device.width, device.height, device.software) * explorationScale;
}
