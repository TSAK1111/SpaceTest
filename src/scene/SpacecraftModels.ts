/**
 * Lightweight multi-part spacecraft and natural satellites. Detailed, textured
 * silhouettes require no external model downloads; repeated hardware is batched
 * into instanced meshes. Geometry is generated during setup, never in update().
 */
import * as THREE from 'three';
import { createNaturalSatelliteTextures } from '../textures/proceduralTextures';

type Disposables = Array<{ dispose: () => void }>;
type Vec = readonly [number, number, number];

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

function own<T extends { dispose: () => void }>(disposables: Disposables, item: T): T {
  disposables.push(item);
  return item;
}
function mesh(parent: THREE.Object3D, name: string, geometry: THREE.BufferGeometry,
  material: THREE.Material, position: Vec, rotation?: Vec) {
  const object = new THREE.Mesh(geometry, material);
  object.name = name;
  object.position.set(...position);
  if (rotation) object.rotation.set(...rotation);
  parent.add(object);
  return object;
}

/** Attach a strut of shared unit-height cylindrical geometry between two points. */
function strut(parent: THREE.Object3D, name: string, geometry: THREE.BufferGeometry,
  material: THREE.Material, start: Vec, end: Vec, width = 1) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
  const axis = b.clone().sub(a);
  const object = mesh(parent, name, geometry, material, a.clone().addScaledVector(axis, 0.5).toArray() as [number,number,number]);
  object.scale.set(width, axis.length(), width);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  return object;
}

function panelGrid(parent: THREE.Group, disposables: Disposables, name: string,
  rows: number, columns: number, size: readonly [number, number], position: Vec) {
  const frameGeo = own(disposables, new THREE.BoxGeometry(size[0] + 0.032, size[1] + 0.032, 0.025));
  const frameMat = own(disposables, new THREE.MeshStandardMaterial({ color: 0x899bac, metalness: 0.63, roughness: 0.48 }));
  const frame = mesh(parent, name + '-frame', frameGeo, frameMat, position);
  const cellGeo = own(disposables, new THREE.BoxGeometry(size[0] / columns * 0.92, size[1] / rows * 0.91, 0.008));
  const cellMat = own(disposables, new THREE.MeshStandardMaterial({ color: 0x182c54, metalness: 0.62, roughness: 0.34, emissive: 0x061a3b, emissiveIntensity: 0.12 }));
  const cells = new THREE.InstancedMesh(cellGeo, cellMat, rows * columns);
  cells.name = name + '-photovoltaic-cells';
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const i = y * columns + x;
      matrix.makeTranslation((x + 0.5) * size[0] / columns - size[0] / 2,
        (y + 0.5) * size[1] / rows - size[1] / 2, 0.017);
      cells.setMatrixAt(i, matrix);
      color.setRGB(0.82 + (i % 5) * 0.02, 0.96 + (i % 3) * 0.02, 1);
      cells.setColorAt(i, color);
    }
  }
  cells.instanceMatrix.needsUpdate = true;
  if (cells.instanceColor) cells.instanceColor.needsUpdate = true;
  frame.add(cells);
  return frame;
}

/** Dish profile opens toward +Y; rim and feed remain visible close-up. */
function parabolicDish(disposables: Disposables, radius: number, depth: number, segments = 48) {
  const points: THREE.Vector2[] = [];
  const rings = 11;
  for (let i = 0; i <= rings; i++) {
    const t = Math.max(0.001, i / rings);
    points.push(new THREE.Vector2(radius * t, depth * t * t));
  }
  return own(disposables, new THREE.LatheGeometry(points, segments));
}

/**
 * James Webb telescope: 18 individual hexagonal segments, five separated
 * sunshield membranes, deployable tripod, mirror backplane, service bus and cells.
 */
export function buildJWSTModel(disposables: Disposables): THREE.Group {
  const group = new THREE.Group();
  group.name = 'jwst-telescope';
  const foil = own(disposables, new THREE.MeshStandardMaterial({
    color: 0xd2d6e2, metalness: 0.78, roughness: 0.32, side: THREE.DoubleSide,
    emissive: 0x222834, emissiveIntensity: 0.12
  }));
  const warmFoil = own(disposables, new THREE.MeshStandardMaterial({
    color: 0xc7a0b7, metalness: 0.75, roughness: 0.33, side: THREE.DoubleSide
  }));
  // Broad, asymmetric six-sided membrane with slight tension creases. All layers
  // reuse one lightweight mesh but have different spans and heights.
  const shieldVertices = new Float32Array([
    0, 0.014, 0, -0.20, 0, 1.03, 0.22, -0.01, 0.99,
    0.83, -0.01, 0.03, 0.51, 0.035, -0.76, -0.54, 0.025, -0.76,
    -0.80, 0, -0.02
  ]);
  const shieldGeo = own(disposables, new THREE.BufferGeometry());
  shieldGeo.setAttribute('position', new THREE.BufferAttribute(shieldVertices, 3));
  shieldGeo.setIndex([0,2,1, 0,3,2, 0,4,3, 0,5,4, 0,6,5, 0,1,6]);
  shieldGeo.computeVertexNormals();
  const frameMat = own(disposables, new THREE.MeshStandardMaterial({ color: 0x59616b, metalness: 0.62, roughness: 0.42 }));
  const strutGeo = own(disposables, new THREE.CylinderGeometry(0.013, 0.013, 1, 8));
  for (let i = 0; i < 5; i++) {
    const layer = mesh(group, 'sunshield-kapton-layer-' + (i + 1), shieldGeo, i % 2 === 0 ? foil : warmFoil, [0, i * 0.041, 0]);
    layer.scale.set(1 - i * 0.043, 1, 1 - i * 0.045);
  }
  strut(group, 'sunshield-port-spreader', strutGeo, frameMat, [0, 0.06, 0], [-0.83, 0.07, 0]);
  strut(group, 'sunshield-starboard-spreader', strutGeo, frameMat, [0, 0.06, 0], [0.85, 0.07, 0]);
  strut(group, 'sunshield-longitudinal-spreader', strutGeo, frameMat, [0, 0.05, -0.74], [0, 0.06, 1.02]);

  // Hex axial grid of radius 2 excluding the centre: exactly JWST's 18 mirrors.
  const gold = own(disposables, new THREE.MeshPhysicalMaterial({
    color: 0xf3c64d, metalness: 0.93, roughness: 0.18,
    clearcoat: 0.16, clearcoatRoughness: 0.15, emissive: 0x54360a, emissiveIntensity: 0.16
  }));
  const carbon = own(disposables, new THREE.MeshStandardMaterial({ color: 0x202d37, metalness: 0.46, roughness: 0.67 }));
  const hexRadius = 0.109;
  const hexGeo = own(disposables, new THREE.CylinderGeometry(hexRadius, hexRadius, 0.018, 6, 1, false, Math.PI / 6));
  const backGeo = own(disposables, new THREE.CylinderGeometry(hexRadius * 1.015, hexRadius * 1.015, 0.027, 6, 1, false, Math.PI / 6));
  const mirrors = new THREE.Group();
  mirrors.name = 'primary-mirror-array';
  mirrors.position.set(0, 0.66, -0.20);
  // Slight lean into the sunshield improves silhouette and boom clearance.
  mirrors.rotation.x = -0.12;
  const face = new THREE.InstancedMesh(hexGeo, gold, 18);
  const backing = new THREE.InstancedMesh(backGeo, carbon, 18);
  face.name = '18-gold-primary-mirror-segments';
  backing.name = '18-carbon-mirror-backplanes';
  const matrix = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), Math.PI / 2);
  const pos = new THREE.Vector3(), scale = new THREE.Vector3(1,1,1), tint = new THREE.Color();
  let i = 0;
  for (let axialQ = -2; axialQ <= 2; axialQ++) {
    for (let axialR = -2; axialR <= 2; axialR++) {
      if (Math.abs(axialQ + axialR) > 2 || (axialQ === 0 && axialR === 0)) continue;
      const x = Math.sqrt(3) * hexRadius * 1.026 * (axialQ + axialR / 2);
      const y = 1.5 * hexRadius * 1.026 * axialR;
      pos.set(x, y, -0.022);
      backing.setMatrixAt(i, matrix.compose(pos, q, scale));
      pos.z = 0;
      face.setMatrixAt(i, matrix.compose(pos, q, scale));
      tint.setRGB(0.91 + (i % 4) * 0.025, 0.91 + ((i + 1) % 4) * 0.021, 0.94 + (i % 3) * 0.02);
      face.setColorAt(i++, tint);
    }
  }
  face.instanceMatrix.needsUpdate = true;
  if (face.instanceColor) face.instanceColor.needsUpdate = true;
  backing.instanceMatrix.needsUpdate = true;
  mirrors.add(backing, face);
  group.add(mirrors);

  const secGeo = own(disposables, new THREE.CylinderGeometry(0.062, 0.058, 0.035, 24));
  mesh(group, 'secondary-mirror', secGeo, gold, [0, 0.66, 0.46], [Math.PI / 2, 0, 0]);
  const secMountGeo = own(disposables, new THREE.CylinderGeometry(0.087, 0.075, 0.015, 16));
  mesh(group, 'secondary-mirror-mount', secMountGeo, carbon, [0, 0.66, 0.49], [Math.PI / 2, 0, 0]);
  strut(group, 'secondary-tripod-port', strutGeo, carbon, [-0.35, 0.42, -0.22], [0, 0.66, 0.48], 1.05);
  strut(group, 'secondary-tripod-starboard', strutGeo, carbon, [0.35, 0.42, -0.22], [0, 0.66, 0.48], 1.05);
  strut(group, 'secondary-tripod-apex', strutGeo, carbon, [0, 0.99, -0.22], [0, 0.66, 0.48], 1.05);
  strut(group, 'mid-backplane-support', strutGeo, frameMat, [0, 0.21, -0.31], [0, 0.60, -0.27], 2.7);

  const busGeo = own(disposables, new THREE.BoxGeometry(0.42, 0.23, 0.40));
  mesh(group, 'spacecraft-equipment-bus', busGeo, frameMat, [0, -0.12, 0.05]);
  const radiator = own(disposables, new THREE.BoxGeometry(0.34, 0.018, 0.31));
  mesh(group, 'radiator-lower', radiator, foil, [0, -0.251, 0.05]);
  const solar = panelGrid(group, disposables, 'solar-array', 3, 8, [0.52, 0.23], [0.02, -0.12, 0.64]);
  solar.rotation.x = Math.PI / 2;
  strut(group, 'solar-hinge', strutGeo, carbon, [0.02,-0.12,0.23], [0.02,-0.12,0.53], 2);
  const lowGain = own(disposables, new THREE.SphereGeometry(0.04, 12, 8));
  mesh(group, 'low-gain-antenna', lowGain, foil, [0.25,-0.07,0.06]);
  return group;
}

/** Voyager 1: high-gain reflector with ribs/feed, 3 finned RTGs, golden record,
 * hexagonal instrument bay, extended magnetometer and science booms. */
export function buildVoyagerModel(disposables: Disposables): THREE.Group {
  const group = new THREE.Group();
  group.name = 'voyager-1-probe';
  const white = own(disposables, new THREE.MeshStandardMaterial({ color: 0xe0e6eb, metalness: 0.22, roughness: 0.5, side: THREE.DoubleSide }));
  const dark = own(disposables, new THREE.MeshStandardMaterial({ color: 0x303b49, metalness: 0.59, roughness: 0.53 }));
  const gold = own(disposables, new THREE.MeshStandardMaterial({ color: 0xe8b63f, metalness: 0.90, roughness: 0.29, emissive: 0x3e2900, emissiveIntensity: 0.16 }));
  const strutGeo = own(disposables, new THREE.CylinderGeometry(0.012, 0.012, 1, 6));
  const dishGeo = parabolicDish(disposables, 0.61, 0.235);
  const dish = mesh(group, 'high-gain-parabolic-antenna', dishGeo, white, [0, 0, 0], [Math.PI / 2, 0, 0]);
  const rimGeo = own(disposables, new THREE.TorusGeometry(0.61, 0.012, 6, 64));
  mesh(group, 'antenna-rim', rimGeo, dark, [0, 0, 0.235]);
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    const edge: Vec = [Math.cos(angle) * 0.58, Math.sin(angle) * 0.58, 0.215];
    strut(group, 'antenna-reinforcement-' + i, strutGeo, white, [0, 0, 0.028], edge, 0.55);
    if (i % 2 === 0) strut(group, 'feed-support-' + i, strutGeo, dark, edge, [0, 0, 0.52], 0.65);
  }
  const feedGeo = own(disposables, new THREE.CylinderGeometry(0.048, 0.035, 0.085, 12));
  mesh(group, 'antenna-feed-horn', feedGeo, white, [0, 0, 0.49], [Math.PI / 2, 0, 0]);

  // Ten-sided equipment module, side panel ribs and record.
  const busGeo = own(disposables, new THREE.CylinderGeometry(0.28, 0.28, 0.23, 10));
  mesh(group, 'instrument-bay', busGeo, dark, [0, 0, -0.15], [Math.PI / 2, 0, 0]);
  const panelGeo = own(disposables, new THREE.BoxGeometry(0.12, 0.15, 0.012));
  for (let k = 0; k < 10; k++) {
    const a = k * Math.PI / 5;
    const panel = mesh(group, 'equipment-panel-' + k, panelGeo, k % 3 === 0 ? gold : dark,
      [Math.cos(a) * 0.276, Math.sin(a) * 0.276, -0.16], [0, 0, a + Math.PI / 2]);
    panel.rotation.y = Math.PI / 2;
  }
  const recordGeo = own(disposables, new THREE.CylinderGeometry(0.105, 0.105, 0.015, 32));
  mesh(group, 'golden-record', recordGeo, gold, [0.29, 0, -0.16], [0, 0, -Math.PI / 2]);
  const grooveGeo = own(disposables, new THREE.TorusGeometry(0.085, 0.0022, 4, 40));
  for (let i = 0; i < 4; i++) {
    const ring = mesh(group, 'record-etching-' + i, grooveGeo, dark, [0.298, 0, -0.16], [0, Math.PI / 2, 0]);
    ring.scale.setScalar(1 - i * 0.18);
  }

  // The RTGs are visibly separate cylinders with radiation-fin rings.
  strut(group, 'rtg-power-boom', strutGeo, dark, [-0.22, 0.02, -0.15], [-1.38, 0.22, -0.16], 1.8);
  const rtgGeo = own(disposables, new THREE.CylinderGeometry(0.065, 0.065, 0.23, 12));
  const finGeo = own(disposables, new THREE.CylinderGeometry(0.084, 0.084, 0.014, 12));
  for (let n = 0; n < 3; n++) {
    const x = -0.77 - n * 0.25;
    const y = 0.13 + n * 0.04;
    mesh(group, 'rtg-' + (n + 1), rtgGeo, dark, [x, y, -0.16], [0, 0, Math.PI / 2 + 0.15]);
    for (let f = -2; f <= 2; f++) mesh(group, 'rtg-cooling-fin', finGeo, white, [x + f * 0.039, y - f * 0.006, -0.16], [0, 0, Math.PI / 2 + 0.15]);
  }
  const mastStart: Vec = [0.23, 0.06, -0.18], mastEnd: Vec = [1.83, 0.20, -0.18];
  strut(group, 'magnetometer-boom', strutGeo, white, mastStart, mastEnd);
  for (let i = 0; i < 5; i++) {
    const x = 0.39 + i * 0.28, y = 0.07 + i * 0.025;
    strut(group, 'magnetometer-tension-brace', strutGeo, dark, [x, y - 0.023, -0.18], [x + 0.28, y + 0.05, -0.18], 0.58);
  }
  const sensorGeo = own(disposables, new THREE.BoxGeometry(0.06, 0.075, 0.06));
  mesh(group, 'magnetometer-terminal', sensorGeo, dark, mastEnd);
  strut(group, 'plasma-wave-antenna-a', strutGeo, white, [0.05,-0.18,-0.22], [0.65,-0.92,-0.23], 0.60);
  strut(group, 'plasma-wave-antenna-b', strutGeo, white, [-0.05,-0.18,-0.22], [-0.68,-0.89,-0.24], 0.60);
  return group;
}

/** Cassini: layered thermal blankets, high gain dish, Huygens capsule,
 * magnetometer and propulsion equipment. */
export function buildCassiniModel(disposables: Disposables): THREE.Group {
  const group = new THREE.Group();
  group.name = 'cassini-orbiter';
  const foil = own(disposables, new THREE.MeshPhysicalMaterial({ color: 0xd4ad46, metalness: 0.84, roughness: 0.37, clearcoat: 0.20, emissive: 0x43330c, emissiveIntensity: 0.09 }));
  const white = own(disposables, new THREE.MeshStandardMaterial({ color: 0xe8edf1, metalness: 0.18, roughness: 0.49, side: THREE.DoubleSide }));
  const metal = own(disposables, new THREE.MeshStandardMaterial({ color: 0x43505c, metalness: 0.72, roughness: 0.48 }));
  const bodyGeo = own(disposables, new THREE.CylinderGeometry(0.27, 0.30, 0.55, 12));
  mesh(group, 'cassini-thermal-blanket-body', bodyGeo, foil, [0, -0.025, 0]);
  const bandGeo = own(disposables, new THREE.CylinderGeometry(0.288,0.288,0.023, 12));
  for (const y of [-0.25, -0.06, 0.12, 0.23]) mesh(group, 'thermal-seam', bandGeo, y === 0.12 ? white : metal, [0, y, 0]);

  const dishGeo = parabolicDish(disposables, 0.48, 0.16, 48);
  mesh(group, 'cassini-high-gain-antenna', dishGeo, white, [0, 0.30, 0]);
  const rim = own(disposables, new THREE.TorusGeometry(0.48, 0.009, 6, 56));
  mesh(group, 'high-gain-antenna-rim', rim, metal, [0, 0.46, 0], [-Math.PI / 2, 0, 0]);
  const feed = own(disposables, new THREE.ConeGeometry(0.068, 0.10, 16));
  mesh(group, 'high-gain-feed', feed, white, [0, 0.56, 0]);
  const rod = own(disposables, new THREE.CylinderGeometry(0.011, 0.011, 1, 8));
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    strut(group, 'antenna-feed-support', rod, metal, [Math.sin(a)*0.41, 0.43, Math.cos(a)*0.41], [0, 0.58, 0], 0.75);
  }
  const capsuleGeo = own(disposables, new THREE.SphereGeometry(0.18, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2 + 0.14));
  const capsule = mesh(group, 'huygens-entry-capsule', capsuleGeo, foil, [0.31, -0.02, 0], [0, 0, -Math.PI / 2]);
  const capsuleRim = own(disposables, new THREE.TorusGeometry(0.18, 0.013, 8, 32));
  mesh(group, 'huygens-heatshield-rim', capsuleRim, metal, [0.31, -0.02, 0], [0, Math.PI / 2, 0]);
  const sensorGeo = own(disposables, new THREE.BoxGeometry(0.14, 0.15, 0.13));
  mesh(group, 'optical-remote-sensing-package', sensorGeo, metal, [-0.28, 0.11, 0.07]);
  const sensorFace = own(disposables, new THREE.CylinderGeometry(0.047, 0.047, 0.013, 16));
  mesh(group, 'optical-aperture', sensorFace, white, [-0.36, 0.12, 0.07], [0, 0, Math.PI / 2]);

  strut(group, 'magnetometer-boom', rod, metal, [-0.24,0.03,0], [-1.47,0.16,0], 1.3);
  for (let i = 0; i < 6; i++) {
    const x = -0.30 - i * 0.18;
    strut(group, 'magnetometer-truss', rod, white, [x,0.015 + i * 0.016,-0.016], [x-0.18,0.065 + i * 0.016,0.01], 0.60);
  }
  const rtgGeo = own(disposables, new THREE.CylinderGeometry(0.050, 0.050, 0.24, 10));
  const finsGeo = own(disposables, new THREE.CylinderGeometry(0.063, 0.063, 0.014, 10));
  for (let n = 0; n < 3; n++) {
    const a = n * Math.PI * 2 / 3 + 0.50, x = 0.32 * Math.sin(a), z = 0.32 * Math.cos(a);
    mesh(group, 'radioisotope-generator-' + n, rtgGeo, metal, [x, -0.18, z]);
    for (let i = -2; i <= 2; i++) mesh(group, 'rtg-fin', finsGeo, white, [x,-0.18+i*0.045,z]);
  }
  const nozzleGeo = own(disposables, new THREE.CylinderGeometry(0.052, 0.107, 0.18, 12, 1, true));
  const darkInside = own(disposables, new THREE.MeshStandardMaterial({ color: 0x1e2328, metalness: 0.25, roughness: 0.75, side: THREE.DoubleSide }));
  for (const x of [-0.09, 0.09]) mesh(group, 'main-propulsion-nozzle', nozzleGeo, darkInside, [x, -0.38, 0]);
  return group;
}

/** Edge-brightened atmospheric scattering: transparent surface avoids a solid halo. */
function titanAtmosphere(disposables: Disposables, radius: number) {
  const geometry = own(disposables, new THREE.SphereGeometry(radius * 1.055, 40, 28));
  const material = own(disposables, new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(0xf9af50) } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main() {
        vNormal = normalize(mat3(modelMatrix) * normal);
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 tint;
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - abs(dot(normalize(vNormal), viewDir)), 2.3);
        gl_FragColor = vec4(tint * (0.57 + 0.43 * rim), rim * 0.47);
      }
    `,
    transparent: true, side: THREE.FrontSide, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const halo = new THREE.Mesh(geometry, material);
  halo.name = 'titan-atmosphere-haze';
  return halo;
}

export function attachSpacecraftAndMoons(
  scene: THREE.Scene,
  planetsMap: Map<string, { mesh: THREE.Object3D; data: { radius: number } }>
): SpacecraftPackHandle {
  const disposables: Disposables = [];
  const jwstPivot = new THREE.Group();
  jwstPivot.name = 'jwst-pivot';
  const jwst = buildJWSTModel(disposables);
  jwst.position.set(6.2, 1.1, 0);
  jwst.scale.setScalar(0.95);
  jwstPivot.add(jwst);
  const earth = planetsMap.get('earth');
  if (earth) earth.mesh.add(jwstPivot);

  const cassiniPivot = new THREE.Group();
  cassiniPivot.name = 'cassini-pivot';
  const cassini = buildCassiniModel(disposables);
  const saturn = planetsMap.get('saturn');
  if (saturn) {
    cassini.position.set(saturn.data.radius * 2.55, saturn.data.radius * 0.42, 0);
    cassini.scale.setScalar(1.3);
    cassini.rotation.set(0.20, -0.6, 0.12);
    cassiniPivot.add(cassini);
    saturn.mesh.add(cassiniPivot);
  }

  const voyagerPivot = new THREE.Group();
  voyagerPivot.name = 'voyager-pivot';
  const voyager = buildVoyagerModel(disposables);
  voyager.position.set(1160, 120, -420);
  voyager.scale.setScalar(4.8);
  voyager.rotation.set(0.25, -0.8, 0.15);
  voyagerPivot.add(voyager);
  scene.add(voyagerPivot);

  const jupiterMoonsPivot = new THREE.Group();
  jupiterMoonsPivot.name = 'jupiter-galilean-moons';
  const jupMoons: Array<{ pivot: THREE.Group; speed: number }> = [];
  const jupiter = planetsMap.get('jupiter');
  if (jupiter) {
    const specs = [
      { id: 'io', r: 0.9, dist: 9.5, bump: 0.045, speed: 0.85, phase: 0.42, inclination: 0.014 },
      { id: 'europa', r: 0.78, dist: 14.5, bump: 0.035, speed: 0.58, phase: 1.82, inclination: 0.023 },
      { id: 'ganymede', r: 1.25, dist: 21, bump: 0.075, speed: 0.36, phase: 3.43, inclination: 0.03 },
      { id: 'callisto', r: 1.12, dist: 28, bump: 0.065, speed: 0.22, phase: 5.38, inclination: 0.036 },
    ] as const;
    for (const s of specs) {
      const plane = new THREE.Group();
      plane.name = 'orbit-plane-' + s.id;
      plane.rotation.z = s.inclination;
      const mp = new THREE.Group();
      mp.name = 'orbit-' + s.id;
      const geo = own(disposables, new THREE.SphereGeometry(s.r, 40, 28));
      const textures = createNaturalSatelliteTextures(s.id);
      disposables.push(textures.map, textures.bumpMap, textures.roughnessMap);
      const mat = own(disposables, new THREE.MeshStandardMaterial({
        map: textures.map, bumpMap: textures.bumpMap, bumpScale: s.bump,
        roughnessMap: textures.roughnessMap, roughness: 0.90, metalness: 0.0
      }));
      const moon = mesh(mp, s.id, geo, mat, [jupiter.data.radius + s.dist, 0, 0]);
      // Tidally locked: orbital pivot rotates while the moon retains the same
      // local orientation relative to Jupiter (no independent artificial spin).
      moon.rotation.y = Math.PI;
      mp.rotation.y = s.phase;
      plane.add(mp);
      jupiterMoonsPivot.add(plane);
      jupMoons.push({ pivot: mp, speed: s.speed });
    }
    jupiter.mesh.add(jupiterMoonsPivot);
  }

  const saturnTitanPivot = new THREE.Group();
  saturnTitanPivot.name = 'saturn-titan-pivot';
  if (saturn) {
    const radius = 1.35;
    const geo = own(disposables, new THREE.SphereGeometry(radius, 40, 28));
    const textures = createNaturalSatelliteTextures('titan');
    disposables.push(textures.map, textures.bumpMap, textures.roughnessMap);
    const material = own(disposables, new THREE.MeshStandardMaterial({
      map: textures.map, roughnessMap: textures.roughnessMap,
      roughness: 0.90, metalness: 0.0
    }));
    const titan = mesh(saturnTitanPivot, 'titan', geo, material, [saturn.data.radius * 3.15, 0.8, 0]);
    titan.add(titanAtmosphere(disposables, radius));
    saturnTitanPivot.rotation.y = 1.7;
    saturn.mesh.add(saturnTitanPivot);
  }
  let disposed = false;
  return {
    jwstPivot, voyagerPivot, cassiniPivot, jupiterMoonsPivot, saturnTitanPivot,
    update(dt, paused) {
      if (paused || disposed || !Number.isFinite(dt)) return;
      jwstPivot.rotation.y += dt * 0.16;
      jwst.rotation.y += dt * 0.2;
      cassiniPivot.rotation.y += dt * 0.34;
      voyagerPivot.rotation.y += dt * 0.012;
      for (const jm of jupMoons) jm.pivot.rotation.y += dt * jm.speed;
      saturnTitanPivot.rotation.y += dt * 0.19;
    },
    setSpacecraftVisible(v) {
      jwstPivot.visible = v;
      voyagerPivot.visible = v;
      cassiniPivot.visible = v;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      jwstPivot.removeFromParent();
      cassiniPivot.removeFromParent();
      voyagerPivot.removeFromParent();
      jupiterMoonsPivot.removeFromParent();
      saturnTitanPivot.removeFromParent();
      for (const d of disposables) d.dispose();
    }
  };
}
