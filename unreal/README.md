# SpaceTest — native Unreal high-fidelity migration

Unreal Engine 5.7+, C++ native game, HLSL through authored Unreal materials.
This branch starts from the original Three.js main revision, not either previous
engine port. It retains the original architecture, terrain field, station interiors,
scooter, inventory pickups, astronomical data, textures and seeded model generators.
No WebView or placeholder replacement for original buildings.

### Cinematic architecture pass

- Real millimetre-scale bevelled geometry: individual split-stone veneer, cedar
  cladding, roof standing seams, structural plates, recessed fixtures, raised
  lettering and upholstered terrace furniture on the four original structures.
- Architecture colour + relief/roughness atlases regenerated at 1024²;
  Fresnel glazing, surface-per-pixel translucent lighting and slope-aware rock
  shading. All original station interiors are now included in the asset export.
- 23 warm practical lights are placed at actual fixture locations; decorative
  overlays do not change original walkable collision.
- Offline preview command: `blender -b -P scripts/render-unreal-architecture.py`.
  This renders the exported meshes with Cycles, not Unreal; the native project
  still requires a UE 5.7+ build and device testing.

## Visual priorities

- Original static meshes, instance transforms, vertex colors, texture colors,
  metallic, roughness, opacity and emission; metric triplanar architectural
  material projection and height-derived detail normals.
- Original ground pigment and five original packed terrain material layers.
  Tile resolution has been increased to 0.5 m around the spawn, 1 m in the
  exploration area and 2 m outside, with layered ridges, erosion strata and
  slope-sensitive rock relief that preserves original road and building pads. Detailed original tree families replace the low-poly horizon
  cones. The original meadow blade/flower generator is densely distributed
  using the original ground density field. Crowned asphalt ribbon geometry,
  gravel shoulders, dashed lane paint and weather-sensitive road roughness.
- NASA Blue Marble photographic Earth atlas at 4096 × 2048 (source 5400 × 2700,
  NASA Earth Observatory/MODIS); Jupiter and Saturn original procedural textures
  regenerated at 4096 × 2048; checksum-pinned NASA Black Marble nighttime
  lights, GEOS-5 cloud opacity and LROC lunar color. Continuous cyclone warping, solar orbital parameters,
  visual body radii, native high-resolution spheres, ring bands and original
  galactic sky atlas; emissive solar surface and atmosphere rim.
- Lumen GI/reflections, Virtual Shadow Maps, Nanite with full-detail fallback,
  Sky Atmosphere, dynamic daylight, height fog, volumetric cloud component,
  physically based terrain and water, high post-processing settings.
- High-fidelity Android target: Vulkan SM5 desktop renderer, ASTC, experimental
  Lumen, ARM64. The priority is visual quality, not support for weak devices.
  Epic documents mobile SM5/Lumen as experimental; this build is not guaranteed
  to install or perform adequately on every Vulkan phone.

## Native gameplay

Three separate cooked map assets: hub, solar observatory, alpine expedition.
Native C++ first-person movement, jump, sprint, touch movement/look, local
waypoint discovery, original pickups, lantern, scooter, and day/night control.
Orbit mode includes body focus, axial/orbital motion, zoom, rate and pause.
The source world is retained. The climate control cycles clear, rain, and snow;
materials respond to wetness and snow cover, fog and daylight change, and
87 animated wildlife actors include birds, butterflies, dragonflies, ibex and
fireflies. Valley and spacecraft ambient loops plus three footstep surfaces
are imported as native audio. Avatar and further deep-space phenomena remain
to be migrated; the new systems still require Unreal build verification.

## Build / open

Requires an authorized Unreal Engine installation (5.7 or a compatible newer
version), Python editor scripting and Interchange, plus supported Android
SDK/NDK setup, Python 3 with Pillow, FFmpeg and network access to pinned NASA
texture sources (or cached, checksum-verified originals). The user/developer must accept Epic's applicable terms.
The actual editor is not redistributed in this repository.

From the repository root on this branch:

```sh
npm ci --ignore-scripts --no-audit --no-fund
node --import tsx scripts/bake-unreal.mjs
python3 scripts/fetch-unreal-earth.py
python3 scripts/prepare-unreal-audio.py
node scripts/verify-unreal.mjs
```

The exporter writes deterministic standard GLB models and PNGs under
`unreal/Generated`. The editor authoring script creates the actual .uasset
StaticMeshes, Texture2Ds, materials, and maps from these files; it checks GLB
scale/axis conversion rather than silently accepting a bad import.

On Linux, after setting `UE_ROOT` to your installed engine:

```sh
export UE_ROOT=/path/to/UnrealEngine
bash scripts/build-unreal-android.sh
# With an authorized GitHub CLI session:
bash scripts/build-unreal-android.sh --publish
```

The script compiles the editor module, imports content via the editor,
cooks/packages an Android ASTC/ARM64 APK, verifies its archive and native
library, computes a checksum, and optionally publishes a prerelease.
A manual GitHub workflow targets a correctly configured dedicated Unreal
runner. It does not use personal Epic credentials or assume a public
GitHub-hosted runner contains Unreal.

## Verification / limitations

The original source export and independent GLB validation have run successfully.
NASA sources: Blue Marble Next Generation, Black Marble 2016, GEOS-5
cloud data and LROC color map; exact URLs and checksums are in the fetch script.
Weather comparison: `blender -b -P scripts/render-unreal-weather.py`.
The Unreal Engine/editor itself is not installed in the development sandbox.
C++ compilation, native material graph compilation, import/cook and Android
device testing therefore remain outstanding, and no APK is claimed.
Progress images are offline Blender renders of the real exported project
assets, not Unreal screenshots; lighting and material graphs may differ.
The APK must be compiled and both maps playtested before it is treated as a
final build.
