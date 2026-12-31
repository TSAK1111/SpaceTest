import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateKeplerianOrbitRadius,
  calculateKeplerianPosition,
  calculateMeanMotion,
  calculateEarthComparisonPct,
  calculateTrailFactor,
  shouldPlanetRotateAxially,
  calculateAxialRotationDelta,
  CLOUD_DRIFT_RATIO,
  computeSmoothAxialSpinStep,
  getPlanetOblateness,
  getPlanetaryNutationAmplitude,
  getPhysicalAxialSpinRate,
  isVisualSpinRetrograde,
  getPlanetCameraProfile,
  computeSunlitCameraOffset,
  getBodySafeCameraRadius,
  clampCameraOutsideSphere,
  PLANET_CAMERA_PROFILES,
  CELESTIAL_DATA
} from './astronomy';

test('CELESTIAL_DATA contains Sun and 9 planets/dwarf planets', () => {
  assert.equal(CELESTIAL_DATA.length, 10);
  assert.equal(CELESTIAL_DATA[0].id, 'sun');
  assert.equal(CELESTIAL_DATA[9].id, 'pluto');
});

test('calculateKeplerianOrbitRadius returns 0 for central Sun', () => {
  const r = calculateKeplerianOrbitRadius(0, 0, 0);
  assert.equal(r, 0);
});

test('calculateKeplerianOrbitRadius matches perihelion (theta=0) and aphelion (theta=PI)', () => {
  const a = 100;
  const e = 0.2;
  // At perihelion (theta = 0): r = a * (1 - e) = 100 * 0.8 = 80
  const rPeri = calculateKeplerianOrbitRadius(a, e, 0);
  assert.ok(Math.abs(rPeri - 80) < 1e-4);

  // At aphelion (theta = Math.PI): r = a * (1 + e) = 100 * 1.2 = 120
  const rAph = calculateKeplerianOrbitRadius(a, e, Math.PI);
  assert.ok(Math.abs(rAph - 120) < 1e-4);
});

test('calculateKeplerianPosition returns correct Cartesian coordinates', () => {
  const pos = calculateKeplerianPosition(100, 0, Math.PI / 2);
  // For circular orbit (e = 0), r = 100, at PI/2: x = 0, z = 100
  assert.ok(Math.abs(pos.x) < 1e-5);
  assert.ok(Math.abs(pos.z - 100) < 1e-5);
  assert.ok(Math.abs(pos.r - 100) < 1e-5);
});

test('calculateMeanMotion returns 0 for Sun (period 0) and positive for planets', () => {
  assert.equal(calculateMeanMotion(0), 0);
  const earthMotion = calculateMeanMotion(365.25);
  const mercuryMotion = calculateMeanMotion(88.0);
  assert.ok(mercuryMotion > earthMotion, 'Mercury should orbit faster than Earth');
});

test('calculateEarthComparisonPct caps within [4, 100]', () => {
  assert.equal(calculateEarthComparisonPct(0.01), 4);
  assert.equal(calculateEarthComparisonPct(12), 100);
  assert.equal(calculateEarthComparisonPct(109.2), 100);
  const earthPct = calculateEarthComparisonPct(1.0);
  assert.ok(earthPct > 4 && earthPct < 15);
});

test('calculateTrailFactor is 1.0 right at planet position and fades backwards', () => {
  const currentAngle = 2.0;
  // Vertex right at planet position
  const factorHead = calculateTrailFactor(currentAngle, currentAngle, 1.0, Math.PI);
  assert.equal(factorHead, 1.0);

  // Vertex slightly behind planet
  const factorNear = calculateTrailFactor(currentAngle, 1.5, 1.0, Math.PI);
  assert.ok(factorNear > 0.5 && factorNear < 1.0);

  // Vertex ahead of planet should be 0 (no trail ahead)
  const factorAhead = calculateTrailFactor(currentAngle, 2.5, 1.0, Math.PI);
  assert.equal(factorAhead, 0.0);
});

test('calculateTrailFactor handles 0/2PI wrap-around correctly', () => {
  // Planet just crossed 0 to 0.1
  const currentAngle = 0.1;
  const TWO_PI = Math.PI * 2;
  // Vertex just before 2PI (e.g. TWO_PI - 0.2) is 0.3 radians behind the planet
  const vertexBehind = TWO_PI - 0.2;
  const factor = calculateTrailFactor(currentAngle, vertexBehind, 1.0, Math.PI);
  assert.ok(factor > 0.7, 'Wrap-around point behind planet should have high trail intensity');

  // Vertex ahead of planet (e.g. 0.4) should have 0
  const factorAhead = calculateTrailFactor(currentAngle, 0.4, 1.0, Math.PI);
  assert.equal(factorAhead, 0.0);
});

test('calculateTrailFactor reverses properly when direction is negative', () => {
  // Moving in reverse: current angle is 2.0, trail extends towards increasing angles
  const currentAngle = 2.0;
  const factorBehindReverse = calculateTrailFactor(currentAngle, 2.5, -1.0, Math.PI);
  assert.ok(factorBehindReverse > 0.5, 'In reverse motion, vertices with higher angles are behind the planet');

  const factorAheadReverse = calculateTrailFactor(currentAngle, 1.5, -1.0, Math.PI);
  assert.equal(factorAheadReverse, 0.0);
});

test('shouldPlanetRotateAxially returns false when globally paused or planet is paused', () => {
  const pausedSet = new Set(['mars', 'jupiter']);
  assert.equal(shouldPlanetRotateAxially('earth', false, pausedSet), true);
  assert.equal(shouldPlanetRotateAxially('mars', false, pausedSet), false);
  assert.equal(shouldPlanetRotateAxially('jupiter', false, pausedSet), false);
  assert.equal(shouldPlanetRotateAxially('earth', true, pausedSet), false);
});

test('calculateAxialRotationDelta calculates rotation correctly or returns 0 when paused', () => {
  const rotSpeed = 0.02;
  const simSpeed = 1.5;
  assert.equal(calculateAxialRotationDelta(rotSpeed, simSpeed, false, false), 0.03);
  assert.equal(calculateAxialRotationDelta(rotSpeed, simSpeed, true, false), 0);
  assert.equal(calculateAxialRotationDelta(rotSpeed, simSpeed, false, true), 0);
});

test('PLANET_CAMERA_PROFILES calibrates Moon visual radius and Saturn ring clearance', () => {
  const moon = getPlanetCameraProfile('moon');
  assert.equal(moon.visualRadius, 0.6);
  assert.ok(moon.focusDistance < 4.0, 'Moon camera should frame actual 0.60 sphere closely');

  const saturn = getPlanetCameraProfile('saturn');
  assert.ok(saturn.focusDistance > saturn.outerExtent * 2.0, 'Saturn camera should clear full ring span');
  assert.ok(saturn.focusElevationRatio >= 0.35, 'Saturn should have elevated framing to showcase rings');

  for (const body of CELESTIAL_DATA) {
    const p = PLANET_CAMERA_PROFILES[body.id];
    assert.ok(p, `Missing camera profile for ${body.id}`);
    assert.ok(p.focusDistance > p.outerExtent, `${body.id} focusDistance must clear outerExtent`);
  }
});

test('computeSunlitCameraOffset places camera on sunlit three-quarter hemisphere', () => {
  const earth = getPlanetCameraProfile('earth');
  // Planet at (+168, 0, 0) -> Sun at origin is toward (-1, 0, 0)
  const off = computeSunlitCameraOffset(earth, 168, 0, 0);
  const mag = Math.hypot(off.x, off.y, off.z);
  assert.ok(Math.abs(mag - earth.focusDistance) < 0.05);
  assert.ok(off.x < 0, 'Camera should sit on the sunlit side facing back toward the planet and terminator');
});

test('computeSmoothAxialSpinStep respects damping factor, reverse time, and delta clamping', () => {
  assert.equal(computeSmoothAxialSpinStep(0.01, 1.0, 1.0, 0, 0.016), 0);
  assert.equal(computeSmoothAxialSpinStep(0.01, 1.0, 1.0, 1.0, 0), 0);

  const forward = computeSmoothAxialSpinStep(0.01, 1.0, 2.0, 0.5, 1 / 60);
  assert.ok(Math.abs(forward - 0.01) < 1e-6);

  const reverse = computeSmoothAxialSpinStep(0.01, -1.5, 1.0, 1.0, 1 / 60);
  assert.ok(Math.abs(reverse - (-0.015)) < 1e-6);

  // Extreme delta spike (e.g. tab backgrounded) must clamp to 0.1s
  const spiked = computeSmoothAxialSpinStep(0.01, 1.0, 1.0, 1.0, 5.0);
  const clamped = computeSmoothAxialSpinStep(0.01, 1.0, 1.0, 1.0, 0.1);
  assert.equal(spiked, clamped);
  assert.ok(CLOUD_DRIFT_RATIO > 1.0, 'Earth cloud layer should super-rotate slightly faster than surface');
});

test('getBodySafeCameraRadius and clampCameraOutsideSphere prevent entering planets or Sun', () => {
  for (const body of CELESTIAL_DATA) {
    const p = PLANET_CAMERA_PROFILES[body.id];
    const safe = getBodySafeCameraRadius(body.id);
    assert.ok(safe > p.visualRadius * 1.18, `${body.id} safe radius must exceed visual sphere & atmosphere`);
    assert.ok(
      p.visualRadius * p.surfaceOffsetFactor >= safe * 0.99,
      `${body.id} surfaceOffsetFactor must sit outside safe collision radius`
    );
  }

  const inside = clampCameraOutsideSphere(101, 0, 0, 100, 0, 0, 12);
  assert.equal(inside.clamped, true);
  assert.ok(Math.abs(Math.hypot(inside.x - 100, inside.y, inside.z) - 12) < 1e-5);

  const outside = clampCameraOutsideSphere(130, 0, 0, 100, 0, 0, 12);
  assert.equal(outside.clamped, false);
  assert.equal(outside.x, 130);

  const exactCenter = clampCameraOutsideSphere(100, 0, 0, 100, 0, 0, 12);
  assert.equal(exactCenter.clamped, true);
  assert.ok(Math.abs(exactCenter.y - 12) < 1e-5);
});

test('getPlanetOblateness, getPhysicalAxialSpinRate and isVisualSpinRetrograde model real physics', () => {
  // Saturn & Jupiter flatten noticeably faster than terrestrial bodies
  assert.ok(getPlanetOblateness('saturn') < getPlanetOblateness('jupiter'));
  assert.ok(getPlanetOblateness('jupiter') < getPlanetOblateness('earth'));
  assert.equal(getPlanetOblateness('mercury'), 1.0);

  // Venus (177.3°), Uranus (97.77°), Pluto (122.5°) must NOT double-invert rotSpeed
  for (const id of ['venus', 'uranus', 'pluto']) {
    const body = CELESTIAL_DATA.find(b => b.id === id)!;
    const localRate = getPhysicalAxialSpinRate(body.axialTilt, body.rotSpeed);
    assert.ok(localRate > 0, `${id} local Y spin should be positive inside >90°-tilted group`);
    assert.equal(isVisualSpinRetrograde(body.axialTilt, body.rotSpeed), true);
  }

  // Earth (23.44°) stays positive & prograde
  const earth = CELESTIAL_DATA.find(b => b.id === 'earth')!;
  assert.ok(getPhysicalAxialSpinRate(earth.axialTilt, earth.rotSpeed) > 0);
  assert.equal(isVisualSpinRetrograde(earth.axialTilt, earth.rotSpeed), false);
  assert.ok(getPlanetaryNutationAmplitude('earth') > 0);
  assert.equal(getPlanetaryNutationAmplitude('mercury'), 0);
});

test('NASA sidereal periods drive all planets at the same independently scaled clock',async()=>{
 const {SIDEREAL_HOURS,getAxialRate,getSiderealHours}=await import('./astronomy');
 const earth=getAxialRate('earth',23.44);
 assert.ok(Math.abs(earth*SIDEREAL_HOURS.earth+Math.PI*2)<1e-10);
 for(const body of CELESTIAL_DATA){
   const rate=getAxialRate(body.id,body.axialTilt);
   assert.ok(Math.abs(Math.abs(rate/earth)-SIDEREAL_HOURS.earth/Math.abs(getSiderealHours(body.id)))<1e-9);
   // Positive actual orbital angle advances +X toward +Z; Three negative local Y does too.
   const projectedSign=Math.sign(rate*Math.cos(body.axialTilt*Math.PI/180));
   assert.equal(projectedSign, getSiderealHours(body.id)<0?1:-1);
 }
 assert.ok(Math.abs(getAxialRate('mercury',.03)/earth)<.02);
 assert.ok(Math.abs(getAxialRate('venus',177.3)/earth)<.005);
});

test('clock and spin steps agree at 60, 30 and slow software frame rates, with exact pause and reverse',async()=>{
 const {astronomyDelta,orbitalDaysPerSecond,orbitalAngleStep,getAxialRate,effectiveAxialStep,formatJulianDate}=await import('./astronomy');
 const rate=getAxialRate('earth',23.44),total=4;
 const integrate=(fps:number,mode:'DISPLAY'|'LINKED',speed:number)=>{
   let days=0,spin=0,orbit=0;
   for(let n=0;n<fps*total;n++){
     const dt=astronomyDelta(1/fps,false);
     const d=dt*speed*orbitalDaysPerSecond(mode);days+=d;orbit+=orbitalAngleStep(365.25,d);
     spin+=effectiveAxialStep(rate,speed,1,dt);
   }
   return {days,spin,orbit};
 };
 for(const mode of ['DISPLAY','LINKED'] as const){
   const a=integrate(60,mode,1);
   for(const fps of [30,5,2]){
     const b=integrate(fps,mode,1);
     assert.ok(Math.abs(a.days-b.days)<1e-9);
     assert.ok(Math.abs(a.spin-b.spin)<1e-9);
     assert.ok(Math.abs(a.orbit-b.orbit)<1e-9);
   }
   const reversed=integrate(30,mode,-1);
   assert.ok(Math.abs(a.spin+reversed.spin)<1e-9);
   assert.ok(Math.abs(a.orbit+reversed.orbit)<1e-9);
 }
 assert.equal(astronomyDelta(.2,true),0);
 assert.equal(astronomyDelta(.2,false,true),0);
 assert.equal(astronomyDelta(90,false),.5);
 assert.equal(effectiveAxialStep(rate,1,1,.1,false),0);
 assert.equal(effectiveAxialStep(rate,0,1,.1),-0);
 assert.equal(orbitalDaysPerSecond('LINKED'),1/24);
 assert.equal(formatJulianDate(1),'JD 2480576.62');
});

test('Moon tidal lock, paused world orientation and gradual resumption have no jumps',async()=>{
 const {nextMoonLocalSpin}=await import('./astronomy');
 const locked=Math.PI/4, step=-.02;
 let local=nextMoonLocalSpin(locked,step,1,1/30,true,true);
 assert.equal(local,locked);
 local=nextMoonLocalSpin(local,step,1,1/30,false,false);
 assert.ok(Math.abs(local+step-locked)<1e-10); // parent rotates, world orientation stays fixed
 const released=nextMoonLocalSpin(local,step,1,1/30,true,true);
 assert.ok(released<local&&released>locked);
 const faster=nextMoonLocalSpin(locked,step,2,1/30,true,false);
 assert.ok(Math.abs(faster-locked-step)<1e-10);
 const reverse=nextMoonLocalSpin(locked,-step,2,1/30,true,false);
 assert.ok(Math.abs(reverse-locked+step)<1e-10);
});
