#!/bin/bash
# Fails when any Mach-O file in the built Mac app links a library outside the app and
# macOS (Homebrew's /opt/homebrew or /usr/local). Issue #4: 0.6.0 shipped a dylib linked
# against the build machine's Homebrew OpenSSL and crashed at launch everywhere else.
# Checks every .app bundle under target/ and the app inside every .dmg (what users download).
set -o pipefail  # no -u: macOS bash 3.2 treats an empty array as unset
shopt -s nullglob

apps=(target/release/bundle/macos/*.app target/*/release/bundle/macos/*.app)
mounts=()
trap 'for m in "${mounts[@]}"; do hdiutil detach -quiet "$m" && rmdir "$m"; done' EXIT
for dmg in target/release/bundle/dmg/*.dmg target/*/release/bundle/dmg/*.dmg; do
  mnt=$(mktemp -d)
  hdiutil attach -nobrowse -readonly -mountpoint "$mnt" "$dmg" >/dev/null || { echo "::error::could not mount $dmg"; exit 1; }
  mounts+=("$mnt")
  apps+=("$mnt"/*.app)
done
[ ${#apps[@]} -gt 0 ] || { echo "::error::no .app bundle or .dmg found under target/"; exit 1; }

bad=0
for app in "${apps[@]}"; do
  n=0
  while IFS= read -r -d '' f; do
    file "$f" | grep -q 'Mach-O' || continue
    n=$((n + 1))
    if hits=$(otool -L "$f" | tail -n +2 | grep -E '/opt/homebrew|/usr/local'); then
      echo "::error::${f#"$app"/} links a library outside the app and macOS"
      echo "$hits"
      bad=1
    fi
  done < <(find "$app" -type f -print0)
  echo "checked $n Mach-O files in $app"
done
exit $bad
