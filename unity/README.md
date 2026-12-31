# SpaceTest — Unity native migration

Unity 6 LTS / URP 17, Android ARM64 (IL2CPP). This branch deliberately starts from the original Three.js revision, not the Godot experiment. Main remains unchanged.

## What is ported

- Separate native space observatory and first-person alpine exploration modes.
- Original deterministic Three.js meshes and instance transforms for the alpine research habitat, all three stations, paths, trees, flowers, boulders, road details, and the mint scooter. The exporter calls the original model functions rather than replacing the buildings with primitives.
- Original terrain sample/pigment field and packed terrain textures; tiled native meshes, collision meshes, GPU-instanced vegetation, near/far vegetation detail.
- 11 original celestial body records, planet textures, Earth clouds and lights, orbital paths, axial rotation, focused camera, time controls and ring bands.
- URP daylight/shadows, metric texture projection, material roughness and metallic response, detail normals, fog, water, procedural sky, bloom/ACES, weather particles.
- Touch controls, movement, jumping, sprinting, scooter mount/dismount, visitable waypoints, day/night and weather. Desktop test controls: WASD, mouse drag, E, Shift, Space.

## Build

1. Install Unity 6000.0.86f1 with Android Build Support, SDK/NDK and OpenJDK using Unity Hub and activate a valid Unity license.
2. In the repository root, run:
   ```sh
   npm ci --ignore-scripts --no-audit --no-fund
   node --import tsx scripts/bake-unity.mjs
   node scripts/verify-unity.mjs
   ```
3. Open the `unity/` directory in Unity. Run **SpaceTest → Prepare project** to generate the URP asset and Boot scene, then open Assets/SpaceTest/Settings/Boot.unity and play. Select Android in Build Profiles.
4. Execute **SpaceTest → Build Android APK**. Output: `unity/Build/Android/SpaceTest.apk`.

CI: `SpaceTest Unity Android` on Actions. Configure valid `UNITY_LICENSE` (and `UNITY_EMAIL` / `UNITY_PASSWORD` if required by your licensing method) through the GitHub repository's encrypted Actions secrets, never in source or chat. Trigger the workflow on `native/unity`. Successful APK builds publish a pre-release and artifact.

The deterministic generated files are intentionally excluded from Git: the build recreates them from the original source. No protected soundtrack is imported.

## Validation and known limitations

The exporter and binary validation ran outside Unity. This is a first native migration, not a certified visual match or complete feature-for-feature release. Unity Editor and a Unity license were unavailable in the development environment; C#/shader compilation, visual inspection, Android installation, actual GPU performance, and touch/physics playtesting remain pending. The terrain mesh LOD, sky and lighting are a native approximation; full dynamic vegetation, original procedural atmospheric scattering, every original astronomical phenomenon, avatar, fauna, inventory, and spacecraft are not yet migrated. The Unity project intentionally keeps original assets at the core instead of inventing substitutes. Do not label any build final until both modes have been tested on hardware.

## Already signed in with the official Unity CLI (named-user)

On the same machine and operating-system user where OAuth sign-in and the
Personal license are active, install the required editor and Android modules
if needed:

```sh
unity install 6000.0.86f1 -m android --cm
```

From the repository root on branch `native/unity`:

```sh
bash scripts/build-unity-local.sh
# With an already-authorized GitHub CLI, publish the verified APK:
bash scripts/build-unity-local.sh --publish
```

This uses the existing Unity and GitHub sessions instead of putting personal
credentials in repository secrets. The script checks that the APK is new,
contains an Android manifest and ARM64 IL2CPP library, and writes a SHA-256
checksum. It does not claim physical-device testing.
