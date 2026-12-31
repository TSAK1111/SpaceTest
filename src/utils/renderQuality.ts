export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';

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
