import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cinematicLensProfile, cinematicPeakToDisplay, CINEMATIC_LENS_GLSL} from './cinematicLens';
import {CinematicColorGradingShader} from './cinematicShaders';

test('cinematic HDR curve monotonically preserves highlights over several stops',()=>{
  const inputs=[0,.0001,.002,.01,.025,.06,.18,.25,.43,.8,1,2,4,8,16,64];
  const values=inputs.map(cinematicPeakToDisplay);
  for(let i=1;i<values.length;i++)assert.ok(values[i]>=values[i-1],`curve reverses at ${inputs[i]}`);
  assert.equal(values[0],0);
  assert.ok(cinematicPeakToDisplay(.18)>.26&&cinematicPeakToDisplay(.18)<.48);
  assert.ok(cinematicPeakToDisplay(1)<.92);
  assert.ok(cinematicPeakToDisplay(4)>cinematicPeakToDisplay(1));
  assert.ok(cinematicPeakToDisplay(16)<=1);
  assert.equal(cinematicPeakToDisplay(NaN),0);
});

test('quality profile leaves expensive lens work off mobile/software',()=>{
  assert.equal(cinematicLensProfile('LOW').lensQuality,0);
  assert.equal(cinematicLensProfile('MEDIUM').lensQuality,1);
  assert.equal(cinematicLensProfile('ULTRA').lensQuality,2);
  assert.equal(cinematicLensProfile('ULTRA',true).lensQuality,0);
  assert.equal(cinematicLensProfile('HIGH'),cinematicLensProfile('HIGH'));
  for(const q of ['LOW','MEDIUM','HIGH','ULTRA'] as const)assert.ok(cinematicLensProfile(q).bloomScale<1);
});

test('existing grading pass has explicit opt-in Cinema controls',()=>{
  assert.equal(CinematicColorGradingShader.uniforms.uCinematicAmount.value,0);
  assert.equal(CinematicColorGradingShader.uniforms.uReducedMotion.value,0);
  assert.equal(CinematicColorGradingShader.uniforms.uCinemaAspect.value,2.39);
  assert.ok(CinematicColorGradingShader.fragmentShader.includes(CINEMATIC_LENS_GLSL));
  assert.ok(CinematicColorGradingShader.fragmentShader.includes('uCinematicAmount >= 0.999'));
  assert.ok(CinematicColorGradingShader.fragmentShader.includes('uFilterColor'));
});

test('watercolor paper grade is separately opt-in and does not affect cinema',()=>{
  assert.equal(CinematicColorGradingShader.uniforms.uEarthPaper.value,0);
  assert.ok(CinematicColorGradingShader.fragmentShader.includes('if (uEarthPaper > 0.5)'));
  assert.ok(CinematicColorGradingShader.fragmentShader.indexOf('uCinematicAmount >= 0.999')<CinematicColorGradingShader.fragmentShader.indexOf('uEarthPaper > 0.5'));
});
