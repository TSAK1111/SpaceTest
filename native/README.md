# SpaceTest: Aurora — Godot 4

Native 3D expedition edition (first playable Android milestone). The original React/Three.js app is unchanged on main. This is not a WebView wrapper: GDScript, native Godot scene graph, physics, materials, controls, particles and persistence.

## Run

Requirements: Node 24+, Godot 4.8 stable and (for Android) Godot Android export templates, JDK, Android SDK platform 36 / build-tools 36.1.0, platform-tools and command-line tools. Android package targets ARM64; SDK versions come from the official export template.

From the repository root:

```sh
node scripts/bake-native.mjs
godot --path native --editor
```

The generator creates deterministic PNG textures and binary terrain from the original `modelPlanetFields.ts`, `earthTerrain.ts`, `EarthTerrainTextures.ts`, `EarthArchitectureMaterials.ts` and `astronomy.ts`. Generated files are ignored rather than duplicated in Git. Near field is a 2 m grid, far field a 16 m grid, with road mask, biome/pigment, forest mask and original station positions.

## Controls

* Orbit: drag the scene to orbit; zoom, select body, scan, change clock, overview or cinematic tour.
* Solid-world landing: Earth, Mercury, Venus, Moon, Mars, Pluto. Sun and gas/ice giants cannot be landed upon.
* Field: WASD or touch arrows, Shift to run, Space jump, drag to look, E interact, Q use, 1–4 select item, V external view, R return to base, Esc orbit.
* Scooter: approach the vehicle and interact; W/S or dedicated touch pedals, A/D steer, Space or brake pedal. Stop before dismount.
* Research loop: catalogue bodies, collect samples, analyse at a station, visit/refuel at outposts and save discoveries on-device. Save uses `user://expedition.json`.
* Quality switches MSAA; clouds, rain, snow, fog, wetness, day/night and local shadows are native. The terrain is a fictional terrain profile from the original.

## Verify

```sh
godot --headless --path native --editor --import --quit
XDG_DATA_HOME="$(mktemp -d)" godot --headless --path native --script res://tests/smoke.gd
```

## Android

Set Android SDK / Java SDK paths in Editor Settings → Export → Android. Export with the Android preset; production signing needs a private key. A CI workflow can export an ARM64 APK, verify with apksigner and attach a workflow artifact. A temporary development certificate is only for testing; keep a stable private signing key (never commit it) to install updates over earlier versions.

The APK is an initial port, not full feature parity: the original cinematic grade, music/Spotify integration, deep-space phenomena, cataclysm, advanced spacecraft, procedural fauna, detailed avatar and photo capture are not migrated here. Rocky worlds share a simplified terrain generator; Earth uses the original terrain and textures with rebuilt native geometry. Scope is independent of the web app, which stays intact. Local smoke tests exercise state transitions and gameplay; device FPS and graphics are not validated by headless tests.

## 0.2 — modos independentes e reconstrução gráfica

The launcher loads either the orbital observatory or a separate first-person expedition. Only the chosen world is instantiated, and returning to the menu unloads it. Vale Aurora starts immediately; Moon, Mars and Venus are separate expedition choices. Research progress and safe field resumes remain on-device. Touch fingers are tracked independently for steering and pedals.

* 2048 × 1024 planet and cloud maps, procedural galaxy sky, illuminated terminator, atmospheric rims, city lights, solar granulation and additional asteroid/ring geometry.
* Retained 2 m collision grid from the original Earth terrain, 1 m material/biome mask, 512 px paving, grass, granite, soil and forest textures with normal detail, moss and wetness. Mipmaps enabled for antialiasing.
* Four independently rebuilt outposts: alpine refuge, ranger cabin, lake laboratory with solar panels, ridge observatory with dome. Textured timber, stone, slate, metal, interior furniture and walkable entries.
* Instanced multi-species trees, layered bough and crown meshes, moving grass, flowers, roadside markers, rocks, birds, tree collision, distance-based crown LOD and chunked foliage.
* New atmosphere, cloud layering, water normals/reflections, rain/snow coverage on terrain, roof and leaves, sun shadows, quality profiles, revised scooter details, mission direction/distance and field map.
* Updated package version 0.2.0. Android 7.0+ (API 24), ARM64, target API 36; device performance and visual quality still require on-device testing. The project uses original procedural assets; it is not a full photorealistic renderer.

The upgrade retains the development package ID; install over the previous APK only if signed with its original certificate. Stable signing requires the same private key.
