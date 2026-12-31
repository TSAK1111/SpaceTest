// Camera interpolation uses wall time rather than the deliberately capped physics
// timestep. Keep the cap to avoid a huge camera teleport when resuming a tab.
export const orbitalFocusBlend = (frameDt: number, rate: number) =>
  1 - Math.exp(-Math.max(0, rate) * Math.min(0.4, Math.max(0, Number.isFinite(frameDt) ? frameDt : 0)));

// A fixed 0.5-unit near plane clips the 0.6-radius Moon even at the camera's
// permitted stand-off. Scale only the close-orbit near plane; retain the far clip.
export const orbitalNearPlane = (visualRadius: number) =>
  Math.min(0.5, Math.max(0.05, visualRadius * 0.08));

// Keep the requested framing distance until both target and camera have arrived.
export const orbitalFocusTolerance = (visualRadius: number) =>
  Math.max(0.025, visualRadius * 0.025);
