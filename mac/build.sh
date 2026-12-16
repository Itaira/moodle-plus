#!/bin/zsh
# Builds the Mac app (Moodle+.app; was מעגל.app until 2026-11-12) and installs it to /Applications. Needs only the Xcode command-line tools.
#   mac/build.sh            build + install
#   mac/build.sh --no-install
#   mac/build.sh --release  build, then publish it for everyone (no install): public/download/Moodle-plus-mac.zip + mac.json.
#                           Bump CFBundleShortVersionString and CFBundleVersion in Info.plist first; installed copies update
#                           themselves to the new build after the next deploy (docs/mac-app.md "Download and updates").
set -euo pipefail
MODE="${1:-}"
cd "${0:A:h}"
ROOT=..; OUT=build; APP="$OUT/Moodle+.app"
rm -rf "$OUT"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$OUT/icon.iconset"

swiftc -O -swift-version 5 -target arm64-apple-macos13 App.swift -o "$OUT/Maagal-arm64"
swiftc -O -swift-version 5 -target x86_64-apple-macos13 App.swift -o "$OUT/Maagal-x86_64"
lipo -create "$OUT/Maagal-arm64" "$OUT/Maagal-x86_64" -output "$APP/Contents/MacOS/Maagal"

swift make-icon.swift "$ROOT/public/icon-512.png" "$OUT/icon-1024.png"
for s in 16 32 128 256 512; do
  sips -z $s $s "$OUT/icon-1024.png" --out "$OUT/icon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$OUT/icon-1024.png" --out "$OUT/icon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$OUT/icon.iconset" -o "$APP/Contents/Resources/AppIcon.icns"

cp Info.plist "$APP/Contents/Info.plist"
codesign --force --sign - "$APP"
echo "built $APP"

if [[ "$MODE" == "--release" ]]; then
  DL="$ROOT/public/download"; ZIP="$DL/Moodle-plus-mac.zip"; mkdir -p "$DL"; rm -f "$ZIP"
  ditto -c -k --sequesterRsrc --keepParent "$APP" "$ZIP"
  PB=/usr/libexec/PlistBuddy; P="$APP/Contents/Info.plist"
  printf '{\n  "version": "%s",\n  "build": %s,\n  "minOS": "%s",\n  "url": "/download/Moodle-plus-mac.zip",\n  "size": %s,\n  "sha256": "%s"\n}\n' \
    "$($PB -c 'Print :CFBundleShortVersionString' "$P")" "$($PB -c 'Print :CFBundleVersion' "$P")" \
    "$($PB -c 'Print :LSMinimumSystemVersion' "$P")" "$(stat -f%z "$ZIP")" "$(shasum -a 256 "$ZIP" | cut -d' ' -f1)" > "$DL/mac.json"
  echo "released $(cat "$DL/mac.json" | tr -d '\n ')"
  exit 0
fi

if [[ "$MODE" != "--no-install" ]]; then
  # The main Applications folder (where Finder looks), not ~/Applications (2026-11-10).
  # Quit a running copy only (by bundle id, so it also catches the old name), then replace both names.
  pgrep -x Maagal >/dev/null && osascript -e 'tell application id "app.vercel.moodle-organizer.mac" to quit' 2>/dev/null || true
  rm -rf ~/Applications/מעגל.app /Applications/מעגל.app ~/Applications/Moodle+.app /Applications/Moodle+.app && cp -R "$APP" /Applications/
  echo "installed /Applications/Moodle+.app"
fi
