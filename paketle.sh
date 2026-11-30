#!/bin/bash
# Agora indirme paketini kaynaktan üretir: kurulu Agora.app'i kopyalar, studio klasörünü günceller,
# kopyayı yerel olarak (ad-hoc) imzalar ve agora deposundaki indir/ klasörüne ZIP olarak koyar.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="${1:-$HOME/Documents/Codex/2026-11-26/ask-m/outputs/Agora.app}"
OUT="${2:-$HERE/indir}"
VERSION="$(sed -n 's/^VERSION = "\(.*\)"/\1/p' "$HERE/studio/version.py")"
WORK="$(mktemp -d)"
cp -R "$APP" "$WORK/Agora.app"
rsync -a --delete --exclude __pycache__ "$HERE/studio/" "$WORK/Agora.app/Contents/Resources/studio/"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$WORK/Agora.app/Contents/Info.plist"
codesign --force --deep -s - "$WORK/Agora.app"
codesign --verify --deep "$WORK/Agora.app"
mkdir -p "$OUT"
(cd "$WORK" && ditto -c -k --keepParent Agora.app "$OUT/Agora-$VERSION-mac.zip")
echo "Hazır: $OUT/Agora-$VERSION-mac.zip"
