export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';

export const QUALITY_POSTFX: Record<GraphicsQuality, { bloom: number; radius: number; threshold: number; streak: number; chroma: number }> = {
  LOW: { bloom: 0.26, radius: 0.28, threshold: 0.86, streak: 0, chroma: 0 },
  MEDIUM: { bloom: 0.36, radius: 0.36, threshold: 0.82, streak: 0.08, chroma: 0.0002 },
  HIGH: { bloom: 0.46, radius: 0.42, threshold: 0.78, streak: 0.14, chroma: 0.0004 },
  ULTRA: { bloom: 0.58, radius: 0.50, threshold: 0.74, streak: 0.24, chroma: 0.0006 },
};

const caps: Record<GraphicsQuality, number> = { LOW: 0.85, MEDIUM: 1.15, HIGH: 1.5, ULTRA: 2 };
const pixelBudgets: Record<GraphicsQuality, number> = { LOW: 900_000, MEDIUM: 1_800_000, HIGH: 3_500_000, ULTRA: 8_300_000 };

// Cap physical pixels as well as DPR: a high-density phone should not
// accidentally allocate several 4K-sized HDR render targets.
export function qualityPixelRatio(quality: GraphicsQuality, dpr: number, width: number, height: number, software = false) {
  const cap = software ? Math.min(caps[quality], 0.85) : caps[quality];
  const budget = software ? Math.min(pixelBudgets[quality], 650_000) : pixelBudgets[quality];
  return Math.max(0.4, Math.min(cap, Math.max(0.4, dpr || 1), Math.sqrt(budget / Math.max(1, width * height))));
}

export function nextAdaptiveScale(scale: number, frameMs: number, targetMs: number) {
  if (frameMs > targetMs * 1.22) return Math.max(0.5, Math.round((scale - 0.1) * 100) / 100);
  if (frameMs < targetMs * 0.83) return Math.min(1, Math.round((scale + 0.05) * 100) / 100);
  return scale;
}

export interface RenderPreferences { quality: GraphicsQuality; adaptive: boolean }
const PREFERENCES_KEY = 'spacetest.render-preferences.v1';
const DEFAULT_PREFERENCES: RenderPreferences = { quality: 'HIGH', adaptive: true };

export function parseRenderPreferences(raw: string | null): RenderPreferences {
  try {
    const parsed = JSON.parse(raw ?? 'null') as Partial<RenderPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFERENCES };
    return {
      quality: Object.prototype.hasOwnProperty.call(caps, parsed.quality ?? '') ? parsed.quality! : DEFAULT_PREFERENCES.quality,
      adaptive: typeof parsed.adaptive === 'boolean' ? parsed.adaptive : DEFAULT_PREFERENCES.adaptive,
    };
  } catch { return { ...DEFAULT_PREFERENCES }; }
}

export function readRenderPreferences(): RenderPreferences {
  try { return parseRenderPreferences(window.localStorage.getItem(PREFERENCES_KEY)); }
  catch { return { ...DEFAULT_PREFERENCES }; }
}

export function saveRenderPreferences(preferences: RenderPreferences) {
  try { window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)); }
  catch { /* unavailable storage should never interrupt the simulator */ }
}
