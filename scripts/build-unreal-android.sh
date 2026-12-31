#!/usr/bin/env bash
# Execute only on a machine with an authorized Unreal Engine install and
# supported Android SDK/NDK. No credentials are read or written by this script.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
case "${1:-}" in '') publish=0;; --publish) publish=1;; *) echo 'Use: bash scripts/build-unreal-android.sh [--publish]';exit 2;;esac
: "${UE_ROOT:?Set UE_ROOT to the installed Unreal Engine 5.7+ root}"
PROJECT="$PWD/unreal/SpaceTest.uproject"
EDITOR="$UE_ROOT/Engine/Binaries/Linux/UnrealEditor"
BUILD="$UE_ROOT/Engine/Build/BatchFiles/Linux/Build.sh"
UAT="$UE_ROOT/Engine/Build/BatchFiles/RunUAT.sh"
for f in "$EDITOR" "$BUILD" "$UAT";do test -x "$f" || { echo "Missing engine executable: $f" >&2;exit 1; };done
commit="$(git rev-parse HEAD)"
if [[ "$publish" == 1 ]];then
 command -v gh >/dev/null
 gh auth status >/dev/null 2>&1
 git diff --quiet HEAD -- || { echo 'Commit source changes before publishing.' >&2;exit 1; }
 gh api "repos/TSAK1111/SpaceTest/commits/$commit" --silent
fi
npm ci --ignore-scripts --no-audit --no-fund
node --import tsx scripts/bake-unreal.mjs
python3 scripts/fetch-unreal-earth.py
python3 scripts/prepare-unreal-audio.py
node scripts/verify-unreal.mjs
mkdir -p "$PWD/unreal/Build"
rm -f unreal/Content/SpaceTestData/import_complete.json
"$BUILD" SpaceTestEditor Linux Development "$PROJECT" -WaitMutex
"$EDITOR" "$PROJECT" -unattended -nop4 -NullRHI -nosplash -NoSound \
 "-ExecutePythonScript=$PWD/unreal/Content/Python/import_spacetest.py" \
 "-abslog=$PWD/unreal/Build/AssetImport.log"
for map in L_Hub L_Orbit L_Expedition;do test -s "unreal/Content/Maps/$map.umap";done
test -s unreal/Content/SpaceTestData/catalog.json
test -s unreal/Content/SpaceTestData/import_complete.json
rm -rf -- unreal/Build/Android
"$UAT" BuildCookRun -project="$PROJECT" -noP4 -platform=Android -cookflavor=ASTC \
 -clientconfig=Development -build -cook -stage -pak -package -archive \
 -archivedirectory="$PWD/unreal/Build/Android" -unattended -utf8output
APK="$(find "$PWD/unreal/Build/Android" -type f -name '*.apk' -print -quit)"
test -n "$APK" && test -s "$APK"
unzip -tq "$APK"
entries="$(unzip -Z1 "$APK")"
grep -Fxq AndroidManifest.xml <<< "$entries"
grep -Eq '^lib/arm64-v8a/lib(Unreal|UE4)\.so$' <<< "$entries"
if [[ "$APK" != "$PWD/unreal/Build/SpaceTest-Unreal.apk" ]];then cp "$APK" unreal/Build/SpaceTest-Unreal.apk;fi
(cd unreal/Build; sha256sum SpaceTest-Unreal.apk > SpaceTest-Unreal.apk.sha256)
if [[ "$publish" == 1 ]];then
 tag="unreal-android-${commit:0:12}"
 gh release view "$tag" --repo TSAK1111/SpaceTest >/dev/null 2>&1 || gh release create "$tag" --repo TSAK1111/SpaceTest --target "$commit" --title "SpaceTest Unreal Android (cinematic Vulkan)" --notes "Experimental high-end Vulkan SM5 build. APK archive verified; physical-device validation pending." --prerelease
 gh release upload "$tag" unreal/Build/SpaceTest-Unreal.apk unreal/Build/SpaceTest-Unreal.apk.sha256 --repo TSAK1111/SpaceTest --clobber
fi
ls -lh unreal/Build/SpaceTest-Unreal.apk
