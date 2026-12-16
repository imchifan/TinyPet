#!/bin/bash
# TinyPet.app and the .dmg to hand out: npm run package (both chips), npm run package -- arm64 | x64 (one). There is no Apple developer certificate, so on another Mac it has to be
# allowed once by hand (安装说明.md). It is signed with a certificate of our own (login keychain, "TinyPet Local Signing"): by that macOS knows every new version for the
# same program and keeps its permissions. Signed ad hoc, each build was a new program to it.
set -euo pipefail
cd "$(dirname "$0")/.."
# (linking against the MacOSX27.0 SDK fails with "tapi error: malformed file", so an older one is taken where there is one)
OLD=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk
if [ -z "${SDKROOT:-}" ] && [ -d "$OLD" ]; then export SDKROOT="$OLD"; fi
export MACOSX_DEPLOYMENT_TARGET=13.0
# (no path of this Mac, with its user's name, in what is handed out)
export RUSTFLAGS="--remap-path-prefix=$HOME=/build"
export CI=true # (the .dmg's window isn't arranged with Finder: that would ask for control over it)
SIGN="TinyPet Local Signing"
if security find-certificate -c "$SIGN" >/dev/null 2>&1; then export APPLE_SIGNING_IDENTITY="$SIGN"; else echo "!! no certificate \"$SIGN\": signed ad hoc, users will have to give the permissions anew"; SIGN=""; fi
python3 scripts/notices.py
V=$(node -p "require('./package.json').version")
mkdir -p release
for chip in ${*:-arm64 x64}; do
  case $chip in arm64) T=aarch64-apple-darwin ;; x64) T=x86_64-apple-darwin ;; *) echo "arm64 or x64, not $chip"; exit 1 ;; esac
  npx tauri build --target "$T"
  if grep -rqi -e "$USER" -e "$HOME" dist; then echo "something of this Mac is in the pages"; exit 1; fi
  B="src-tauri/target/$T/release/bundle"
  if strings -a "$B/macos/TinyPet.app/Contents/MacOS/TinyPet" | grep -q "$HOME"; then echo "a path of this Mac is in the app"; exit 1; fi
  if [ -n "$SIGN" ] && ! codesign -d -r- "$B/macos/TinyPet.app" 2>&1 | grep -q "certificate leaf"; then echo "not signed with our certificate"; exit 1; fi
  cp -f "$B"/dmg/*_"$V"_*.dmg "release/TinyPet-$V-mac-$chip.dmg"
  rm -rf "$B/macos/TinyPet.app" # (or Spotlight and the app list show it as a second TinyPet)
done
ls -la release
