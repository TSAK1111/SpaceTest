import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCinematicQualityProfile, nextCinematicAdaptiveScale, getModeRenderRatio } from './cinematicQuality';
import { qualityPixelRatio } from './renderQuality';

const desktop = { width: 1920, height: 1080, dpr: 1, maxTextureSize: 16384, maxRenderbufferSize: 16384 };

test('studio supersamples standard desktop displays and fidelity raises the independent budget', () => {
  const normal = qualityPixelRatio('HIGH', desktop.dpr, desktop.width, desktop.height);
  const adaptive = getCinematicQualityProfile('ADAPTIVE', desktop);
  const studio = getCinematicQualityProfile('STUDIO', desktop);
  const fidelity = getCinematicQualityProfile('FIDELITY', desktop);
  assert.ok(adaptive.ratio > normal);
  assert.ok(studio.ratio > adaptive.ratio);
  assert.ok(studio.pixelCount >= 8_290_000 && studio.pixelCount <= 8_300_000);
  assert.ok(fidelity.pixelCount > studio.pixelCount && fidelity.pixelCount <= 12_000_000);
  assert.ok(fidelity.bloomSizeScale > studio.bloomSizeScale);
  assert.equal(fidelity.adaptive, false);
  assert.equal(getCinematicQualityProfile('FIDELITY', desktop, 0.5).ratio, fidelity.ratio);
});

test('high-DPR desktop and unusually large or wide screens respect physical and GL limits', () => {
  const huge = { ...desktop, width: 10000, height: 1800, dpr: 4, maxTextureSize: 4096, maxRenderbufferSize: 2048 };
  const profile = getCinematicQualityProfile('FIDELITY', huge);
  assert.ok(profile.width <= 2048);
  assert.ok(profile.height <= 2048);
  assert.ok(profile.pixelCount <= 12_000_000);
  assert.ok(profile.width * profile.bloomSizeScale / 2 <= 2048);
  assert.ok(profile.ratio < 0.4);
  assert.equal(profile.constrained, true);
});

test('mobile, low-memory and software contexts remain conservative even in fidelity mode', () => {
  const phone = getCinematicQualityProfile('FIDELITY', {...desktop,width:430,height:932,dpr:3.5,mobile:true});
  const lowMemory = getCinematicQualityProfile('FIDELITY',{...desktop,memoryGB:4});
  const software = getCinematicQualityProfile('FIDELITY',{...desktop,software:true,dpr:3});
  assert.ok(phone.ratio <= 1.6 && phone.pixelCount <= 2_600_000);
  assert.ok(lowMemory.pixelCount <= 2_600_000);
  assert.ok(phone.adaptive && lowMemory.adaptive);
  assert.ok(software.ratio <= 0.85 && software.pixelCount <= 650_000);
  assert.equal(software.antialias, false);
  assert.equal(software.adaptive, false);
  assert.ok(software.bloomSizeScale < 1);
});

test('adaptive cinema scale is bounded, ignores invalid samples and recovers gradually', () => {
  assert.equal(nextCinematicAdaptiveScale(1, 95, 40), 0.88);
  assert.equal(nextCinematicAdaptiveScale(0.88, 50, 40), 0.81);
  assert.equal(nextCinematicAdaptiveScale(0.81, 35, 40), 0.81);
  assert.equal(nextCinematicAdaptiveScale(0.81, 23, 40), 0.84);
  assert.equal(nextCinematicAdaptiveScale(0.65, 100, 40, 0.65), 0.65);
  assert.equal(nextCinematicAdaptiveScale(0.99, 10, 40), 1);
  assert.equal(nextCinematicAdaptiveScale(0.8, NaN, 40), 0.8);
  assert.ok(Number.isFinite(getCinematicQualityProfile('STUDIO',{width:NaN,height:0,dpr:Infinity}).ratio));
});

test('switching cinema on and off cannot overwrite the exploration profile or adaptive scale', () => {
  const before = getModeRenderRatio(false, 'MEDIUM', 0.72, 'STUDIO', 1, desktop);
  const cinema = getModeRenderRatio(true, 'MEDIUM', 0.72, 'STUDIO', 0.9, desktop);
  const after = getModeRenderRatio(false, 'MEDIUM', 0.72, 'FIDELITY', 0.6, desktop);
  assert.ok(cinema > before);
  assert.equal(before, after);
  assert.equal(after, qualityPixelRatio('MEDIUM', desktop.dpr, desktop.width, desktop.height) * 0.72);
});
