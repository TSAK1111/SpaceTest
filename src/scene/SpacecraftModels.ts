/**
 * Composite Multi-Part Procedural Spacecraft & Natural Satellite Builders
 * All models are assembled as PBR THREE.Group hierarchies with zero external asset dependencies.
 */

import * as THREE from 'three';

export interface SpacecraftPackHandle {
  jwstPivot: THREE.Group;
  voyagerPivot: THREE.Group;
  cassiniPivot: THREE.Group;
  jupiterMoonsPivot: THREE.Group;
  saturnTitanPivot: THREE.Group;
  update: (dt: number, paused: boolean) => void;
  setSpacecraftVisible: (v: boolean) => void;
  dispose: () => void;
}

/**
 * James Webb Space Telescope (JWST) composite model
 * 5-layer diamond sunshield, golden hexagonal primary mirror, secondary boom, rear bus.
 */
export function buildJWSTModel(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const group = new THREE.Group();
  group.name = 'jwst-telescope';

  // Diamond Sunshield (multi-layer Kapton foil)
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.95);
  shieldShape.lineTo(0.46, 0);
  shieldShape.lineTo(0, -0.95);
  shieldShape.lineTo(-0.46, 0);
  shieldShape.closePath();

  const shieldGeo = new THREE.ShapeGeometry(shieldShape);
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0xd9d2dc,
    metalness: 0.88,
    roughness: 0.22,
    side: THREE.DoubleSide
  });
  const shieldPinkMat = new THREE.MeshStandardMaterial({
    color: 0xe8b5d2,
    metalness: 0.85,
    roughness: 0.26,
    side: THREE.DoubleSide
  });

  for (let i = 0; i < 3; i++) {
    const layer = new THREE.Mesh(shieldGeo, i === 2 ? shieldPinkMat : shieldMat);
    layer.rotation.x = Math.PI / 2;
    layer.position.y = i * 0.045;
    layer.scale.setScalar(1 - i * 0.06);
    group.add(layer);
  }

  // Primary Mirror Array (cluster of golden hexagons)
  const hexGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.03, 6);
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffc83b,
    metalness: 0.98,
    roughness: 0.14,
    emissive: 0x3b2400,
    emissiveIntensity: 0.25
  });
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(0, 0.42, -0.14);
  const offsets: Array<[number, number]> = [
    [0, 0],
    [0.19, 0], [-0.19, 0],
    [0.095, 0.165], [-0.095, 0.165],
    [0.095, -0.165], [-0.095, -0.165]
  ];
  for (const [ox, oy] of offsets) {
    const hex = new THREE.Mesh(hexGeo, goldMat);
    hex.rotation.x = Math.PI / 2;
    hex.position.set(ox, oy, 0);
    mirrorGroup.add(hex);
  }
  group.add(mirrorGroup);

  // Secondary mirror & tripod boom
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x202733, metalness: 0.55, roughness: 0.55 });
  const boomGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.65, 6);
  const boomTop = new THREE.Mesh(boomGeo, strutMat);
  boomTop.position.set(0, 0.64, 0.16);
  boomTop.rotation.x = Math.PI / 2 + 0.35;
  group.add(boomTop);

  const secGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12);
  const secMirror = new THREE.Mesh(secGeo, goldMat);
  secMirror.rotation.x = Math.PI / 2;
  secMirror.position.set(0, 0.44, 0.45);
  group.add(secMirror);

  // Spacecraft bus under sunshield
  const busGeo = new THREE.BoxGeometry(0.28, 0.14, 0.32);
  const bus = new THREE.Mesh(busGeo, strutMat);
  bus.position.set(0, -0.09, 0);
  group.add(bus);

  disposables.push(shieldGeo, shieldMat, shieldPinkMat, hexGeo, goldMat, strutMat, boomGeo, secGeo, busGeo);
  return group;
}

/**
 * Voyager 1 deep-space probe composite model
 * LatheGeometry high-gain parabolic dish, octagonal bus, RTG boom, magnetometer mast.
 */
export function buildVoyagerModel(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const group = new THREE.Group();
  group.name = 'voyager-1-probe';

  // Parabolic High-Gain Dish
  const dishPoints = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.22, 0.04),
    new THREE.Vector2(0.45, 0.15),
    new THREE.Vector2(0.62, 0.30)
  ];
  const dishGeo = new THREE.LatheGeometry(dishPoints, 24);
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xecf1f7, roughness: 0.42, metalness: 0.18, side: THREE.DoubleSide });
  const dish = new THREE.Mesh(dishGeo, whiteMat);
  dish.rotation.x = Math.PI / 2;
  group.add(dish);

  // Central octagonal instrument bus
  const busGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.20, 8);
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.55, metalness: 0.72 });
  const bus = new THREE.Mesh(busGeo, darkMetal);
  bus.rotation.x = Math.PI / 2;
  bus.position.z = -0.14;
  group.add(bus);

  // Golden Record accent plaque
  const recGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16);
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd04d, metalness: 0.96, roughness: 0.18, emissive: 0x442a00, emissiveIntensity: 0.3 });
  const record = new THREE.Mesh(recGeo, goldMat);
  record.position.set(0.26, 0, -0.14);
  record.rotation.z = Math.PI / 2;
  group.add(record);

  // RTG Power Boom
  const boomGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.95, 6);
  const rtgBoom = new THREE.Mesh(boomGeo, darkMetal);
  rtgBoom.rotation.z = Math.PI / 2;
  rtgBoom.position.set(-0.62, 0, -0.14);
  group.add(rtgBoom);

  const rtgCanGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8);
  const rtgCan = new THREE.Mesh(rtgCanGeo, darkMetal);
  rtgCan.rotation.z = Math.PI / 2;
  rtgCan.position.set(-1.05, 0, -0.14);
  group.add(rtgCan);

  // Long Magnetometer Mast
  const mastGeo = new THREE.CylinderGeometry(0.01, 0.01, 1.55, 5);
  const mast = new THREE.Mesh(mastGeo, whiteMat);
  mast.rotation.z = Math.PI / 2;
  mast.position.set(0.95, 0.08, -0.12);
  group.add(mast);

  // Subtle status beacon so users can spot Voyager against deep space
  const beaconGeo = new THREE.SphereGeometry(0.06, 8, 8);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x5ce6ff });
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, 0, 0.32);
  group.add(beacon);

  disposables.push(dishGeo, whiteMat, busGeo, darkMetal, recGeo, goldMat, boomGeo, rtgCanGeo, mastGeo, beaconGeo, beaconMat);
  return group;
}

/**
 * Cassini-style ring orbiter composite model for Saturn
 */
export function buildCassiniModel(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const group = new THREE.Group();
  group.name = 'cassini-orbiter';

  const foilMat = new THREE.MeshStandardMaterial({ color: 0xe2b64b, metalness: 0.9, roughness: 0.24 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeef3f8, metalness: 0.15, roughness: 0.45, side: THREE.DoubleSide });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x384152, metalness: 0.78, roughness: 0.4 });

  const bodyGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.62, 10);
  const body = new THREE.Mesh(bodyGeo, foilMat);
  group.add(body);

  const dishGeo = new THREE.SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, 0, 0.75);
  const dish = new THREE.Mesh(dishGeo, whiteMat);
  dish.position.y = 0.26;
  dish.rotation.x = Math.PI;
  group.add(dish);

  const magGeo = new THREE.CylinderGeometry(0.014, 0.014, 1.3, 6);
  const mag = new THREE.Mesh(magGeo, metalMat);
  mag.rotation.z = Math.PI / 2;
  mag.position.set(0.72, 0.05, 0);
  group.add(mag);

  const nozzleGeo = new THREE.ConeGeometry(0.14, 0.24, 10);
  const nozzle = new THREE.Mesh(nozzleGeo, metalMat);
  nozzle.position.y = -0.38;
  group.add(nozzle);

  disposables.push(foilMat, whiteMat, metalMat, bodyGeo, dishGeo, magGeo, nozzleGeo);
  return group;
}

/**
 * Adds Galilean Moons (Jupiter), Titan with hazy atmosphere (Saturn),
 * JWST (Earth L2), Cassini (Saturn), and Voyager 1 (outer system).
 */
export function attachSpacecraftAndMoons(
  scene: THREE.Scene,
  planetsMap: Map<string, { mesh: THREE.Object3D; data: { radius: number } }>
): SpacecraftPackHandle {
  const disposables: Array<{ dispose: () => void }> = [];

  // JWST orbiting Earth outer region
  const jwstPivot = new THREE.Group();
  jwstPivot.name = 'jwst-pivot';
  const jwst = buildJWSTModel(disposables);
  jwst.position.set(6.2, 1.1, 0);
  jwst.scale.setScalar(0.95);
  jwstPivot.add(jwst);
  const earth = planetsMap.get('earth');
  if (earth) earth.mesh.add(jwstPivot);

  // Cassini orbiting Saturn
  const cassiniPivot = new THREE.Group();
  cassiniPivot.name = 'cassini-pivot';
  const cassini = buildCassiniModel(disposables);
  const saturn = planetsMap.get('saturn');
  if (saturn) {
    cassini.position.set(saturn.data.radius * 2.55, saturn.data.radius * 0.42, 0);
    cassini.scale.setScalar(1.3);
    cassiniPivot.add(cassini);
    saturn.mesh.add(cassiniPivot);
  }

  // Voyager 1 cruising beyond Neptune in the outer Kuiper expanse
  const voyagerPivot = new THREE.Group();
  voyagerPivot.name = 'voyager-pivot';
  const voyager = buildVoyagerModel(disposables);
  voyager.position.set(1160, 120, -420);
  voyager.scale.setScalar(4.8);
  voyager.rotation.set(0.25, -0.8, 0.15);
  voyagerPivot.add(voyager);
  scene.add(voyagerPivot);

  // Jupiter Galilean Moons (Io, Europa, Ganymede, Callisto)
  const jupiterMoonsPivot = new THREE.Group();
  jupiterMoonsPivot.name = 'jupiter-galilean-moons';
  const jupMoons: Array<{ pivot: THREE.Group; speed: number }> = [];
  const jupiter = planetsMap.get('jupiter');
  if (jupiter) {
    const specs = [
      { r: 0.9, dist: jupiter.data.radius + 9.5, color: 0xe8c75a, rough: 0.85, speed: 0.85 },  // Io
      { r: 0.78, dist: jupiter.data.radius + 14.5, color: 0xd9e4eb, rough: 0.38, speed: 0.58 }, // Europa
      { r: 1.25, dist: jupiter.data.radius + 21.0, color: 0xa69b8d, rough: 0.82, speed: 0.36 }, // Ganymede
      { r: 1.12, dist: jupiter.data.radius + 28.0, color: 0x7a7068, rough: 0.92, speed: 0.22 }  // Callisto
    ];
    for (const s of specs) {
      const mp = new THREE.Group();
      const geo = new THREE.SphereGeometry(s.r, 20, 20);
      const mat = new THREE.MeshStandardMaterial({ color: s.color, roughness: s.rough, metalness: 0.05 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(s.dist, (Math.random() - 0.5) * 0.6, 0);
      mp.rotation.y = Math.random() * Math.PI * 2;
      mp.add(mesh);
      jupiterMoonsPivot.add(mp);
      jupMoons.push({ pivot: mp, speed: s.speed });
      disposables.push(geo, mat);
    }
    jupiter.mesh.add(jupiterMoonsPivot);
  }

  // Saturn's Titan with warm amber nitrogen atmosphere halo
  const saturnTitanPivot = new THREE.Group();
  saturnTitanPivot.name = 'saturn-titan-pivot';
  if (saturn) {
    const tGeo = new THREE.SphereGeometry(1.35, 24, 24);
    const tMat = new THREE.MeshStandardMaterial({ color: 0xdba555, roughness: 0.65, metalness: 0.05 });
    const titan = new THREE.Mesh(tGeo, tMat);
    titan.position.set(saturn.data.radius * 3.15, 0.8, 0);

    const hGeo = new THREE.SphereGeometry(1.62, 20, 20);
    const hMat = new THREE.MeshBasicMaterial({
      color: 0xffaa3d,
      transparent: true,
      opacity: 0.24,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Mesh(hGeo, hMat);
    titan.add(halo);
    saturnTitanPivot.add(titan);
    saturn.mesh.add(saturnTitanPivot);
    disposables.push(tGeo, tMat, hGeo, hMat);
  }

  return {
    jwstPivot,
    voyagerPivot,
    cassiniPivot,
    jupiterMoonsPivot,
    saturnTitanPivot,
    update(dt, paused) {
      if (paused) return;
      jwstPivot.rotation.y += dt * 0.16;
      jwst.rotation.y += dt * 0.2;
      cassiniPivot.rotation.y += dt * 0.34;
      voyagerPivot.rotation.y += dt * 0.012;
      for (const jm of jupMoons) {
        jm.pivot.rotation.y += dt * jm.speed;
      }
      saturnTitanPivot.rotation.y += dt * 0.19;
    },
    setSpacecraftVisible(v) {
      jwstPivot.visible = v;
      voyagerPivot.visible = v;
      cassiniPivot.visible = v;
    },
    dispose() {
      jwstPivot.removeFromParent();
      cassiniPivot.removeFromParent();
      voyagerPivot.removeFromParent();
      jupiterMoonsPivot.removeFromParent();
      saturnTitanPivot.removeFromParent();
      for (const d of disposables) d.dispose();
    }
  };
}
