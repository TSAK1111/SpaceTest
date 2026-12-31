#!/usr/bin/env bash
# Run on a machine where the official Unity CLI is already signed in and licensed.
# Never export OAuth tokens or account passwords. Use gh's existing authentication.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
publish=0
case "${1:-}" in
  '') ;;
  --publish) publish=1 ;;
  *) printf 'Usage: bash scripts/build-unity-local.sh [--publish]\n' >&2; exit 2 ;;
esac

CLI="${UNITY_CLI:-unity}"
if ! command -v "$CLI" >/dev/null 2>&1 && [[ -x "$HOME/.local/bin/unity" ]]; then CLI="$HOME/.local/bin/unity"; fi
command -v "$CLI" >/dev/null 2>&1 || { echo 'Install the official Unity CLI first.' >&2; exit 1; }
command -v node >/dev/null && command -v npm >/dev/null && command -v unzip >/dev/null || { echo 'Node.js, npm and unzip are required.' >&2; exit 1; }

commit="$(git rev-parse HEAD)"
if [[ "$publish" == 1 ]]; then
  command -v gh >/dev/null || { echo 'Install and authenticate GitHub CLI for publishing.' >&2; exit 1; }
  git diff --quiet HEAD -- || { echo 'Commit the source changes before publishing a release.' >&2; exit 1; }
  gh auth status >/dev/null 2>&1 || { echo 'Authenticate GitHub CLI using its official login flow.' >&2; exit 1; }
  # Confirm the exact source revision is available in the requested repository.
  gh api "repos/TSAK1111/SpaceTest/commits/$commit" --silent
fi

# Show official licensing status. This must succeed on an already activated machine.
"$CLI" license status
version="$(sed -n 's/^m_EditorVersion: //p' unity/ProjectSettings/ProjectVersion.txt | head -n 1)"
[[ -n "$version" ]] || { echo 'ProjectVersion.txt does not specify an editor version.' >&2; exit 1; }
echo "Required editor: $version (Android Build Support, JDK, SDK and NDK)"
echo "Install if absent: unity install $version -m android --cm"

npm ci --ignore-scripts --no-audit --no-fund
node --import tsx scripts/bake-unity.mjs
node scripts/verify-unity.mjs
project="$PWD/unity"
mkdir -p "$project/Build/Android"
apk="$project/Build/Android/SpaceTest.apk"
# Remove stale output so a failed build cannot be mistaken for success.
rm -f -- "$apk"
"$CLI" run "$project" --editor-version "$version" --non-interactive \
  --log-file "$project/Build/Android/build.log" -- \
  -nographics -quit -buildTarget Android -executeMethod SpaceTest.Editor.AndroidBuild.Build

test -s "$apk"
unzip -tq "$apk"
entries="$(unzip -Z1 "$apk")"
grep -Fxq 'AndroidManifest.xml' <<< "$entries"
grep -Fxq 'lib/arm64-v8a/libil2cpp.so' <<< "$entries"
if command -v sha256sum >/dev/null; then
  (cd "$(dirname "$apk")"; sha256sum SpaceTest.apk > SpaceTest.apk.sha256)
else
  (cd "$(dirname "$apk")"; shasum -a 256 SpaceTest.apk > SpaceTest.apk.sha256)
fi
echo "Verified ARM64 Unity APK: $apk"
ls -lh "$apk"

if [[ "$publish" == 1 ]]; then
  tag="unity-android-${commit:0:12}"
  if ! gh release view "$tag" --repo TSAK1111/SpaceTest >/dev/null 2>&1; then
    gh release create "$tag" --repo TSAK1111/SpaceTest --target "$commit" \
      --title "SpaceTest Unity Android" \
      --notes "Native ARM64 Android build. APK structure verified; physical-device visual and performance testing remains pending." \
      --prerelease
  fi
  gh release upload "$tag" "$apk" "$apk.sha256" --repo TSAK1111/SpaceTest --clobber
  gh release view "$tag" --repo TSAK1111/SpaceTest --json url,assets
fi
