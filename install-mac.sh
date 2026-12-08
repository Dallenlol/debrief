#!/bin/bash
# Install or update Debrief on a Mac:
#   curl -fsSL https://raw.githubusercontent.com/Dallenlol/debrief/main/install-mac.sh | bash
#
# Downloads the latest release for this Mac (Apple Silicon or Intel), checks it against the
# release's SHA-256 list, copies Debrief.app to /Applications (or ~/Applications) and clears
# the download quarantine. Debrief is not notarized yet, so without that last step macOS
# refuses to open it. Your recordings and settings are not touched.
# DEBRIEF_TAG=v0.6.0 installs a specific release; DEBRIEF_DEST=<dir> installs elsewhere.
set -euo pipefail

repo="Dallenlol/debrief"
case "$(uname -m)" in
  arm64)  flavor="aarch64-apple-silicon"; sums="macos-arm64" ;;
  x86_64) flavor="x64-intel";             sums="macos-x64" ;;
  *) echo "Debrief supports Apple Silicon and Intel Macs only (this is $(uname -m))." >&2; exit 1 ;;
esac

tag="${DEBRIEF_TAG:-}"
if [ -z "$tag" ]; then
  tag=$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -1)
fi
[ -n "$tag" ] || { echo "Could not find the latest Debrief release." >&2; exit 1; }
ver="${tag#v}"
dmg="Debrief_${ver}_${flavor}.dmg"
base="https://github.com/$repo/releases/download/$tag"

tmp=$(mktemp -d)
trap 'hdiutil detach -quiet "$tmp/mnt" 2>/dev/null || true; rm -rf "$tmp"' EXIT

echo "Downloading Debrief $ver for $( [ "$flavor" = x64-intel ] && echo "Intel" || echo "Apple Silicon" )..."
curl -fL --progress-bar -o "$tmp/$dmg" "$base/$dmg"
curl -fsSL -o "$tmp/sums.txt" "$base/SHA256SUMS-$sums.txt"
expected=$(awk -v f="$dmg" '$2 == f || $2 == "*" f { print $1 }' "$tmp/sums.txt")
actual=$(shasum -a 256 "$tmp/$dmg" | awk '{ print $1 }')
if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then
  echo "Checksum check failed for $dmg; nothing was installed." >&2
  exit 1
fi

mkdir "$tmp/mnt"
hdiutil attach -quiet -nobrowse -readonly -mountpoint "$tmp/mnt" "$tmp/$dmg"

dest="${DEBRIEF_DEST:-/Applications}"
[ -w "$dest" ] || dest="$HOME/Applications"
mkdir -p "$dest"
osascript -e 'tell application "Debrief" to quit' >/dev/null 2>&1 || true
rm -rf "$dest/Debrief.app"
ditto "$tmp/mnt/Debrief.app" "$dest/Debrief.app"
xattr -dr com.apple.quarantine "$dest/Debrief.app" 2>/dev/null || true

echo "Installed Debrief $ver in $dest."
[ -n "${DEBRIEF_DEST:-}" ] || open "$dest/Debrief.app"
