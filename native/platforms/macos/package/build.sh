#!/bin/bash
# The app for a Mac: "MUME Cockpit.app", the .dmg it is given out in, and the
# .zip that the app updates itself from (src/package.rs). On a Mac.
#   build.sh <the built mumecockpit> <ANGLE's folder> <out folder>
# Signed "ad hoc": Apple's processors run nothing unsigned, and it costs nothing;
# it says nothing of who made it, so the player lets the app through once (README.md).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../../../.." && pwd)
bin=$1; angle=$2; mkdir -p "$3"; out=$(cd "$3" && pwd)
version=$("$bin" --version)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
app="$work/disk/MUME Cockpit.app"; c="$app/Contents"
mkdir -p "$c/MacOS" "$c/Frameworks" "$c/Resources/assets"

cp "$bin" "$c/MacOS/mumecockpit"
strip -S -x "$c/MacOS/mumecockpit"
cp "$angle/libEGL.dylib" "$angle/libGLESv2.dylib" "$c/Frameworks/"
# What the app reads of the web's files. It looks beside itself (`paint::assets`), where a
# signature takes programs only: hence the link.
for d in fonts map portraits tokens; do cp -R "$root/public/$d" "$c/Resources/assets/"; done
ln -s ../Resources/assets "$c/MacOS/assets"
cp "$root/LICENSE" "$root/THIRD_PARTY_NOTICES.md" "$c/Resources/"
cp "$angle/LICENSE" "$c/Resources/LICENSE-ANGLE"
node "$root/native/platforms/linux/package/licences.mjs" "$c/Resources/libraries.txt" aarch64-apple-darwin

mkdir "$work/icon.iconset"
for n in 16 32 128 256 512; do
  sips -z $n $n "$here/icon.png" --out "$work/icon.iconset/icon_${n}x$n.png" > /dev/null
  sips -z $((n * 2)) $((n * 2)) "$here/icon.png" --out "$work/icon.iconset/icon_${n}x$n@2x.png" > /dev/null
done
iconutil -c icns "$work/icon.iconset" -o "$c/Resources/icon.icns"
sed "s/VERSION/$version/" "$here/Info.plist" > "$c/Info.plist"
plutil -lint "$c/Info.plist"

# From the inside out. The app's name is what its signature is known by, not the sum of its
# bytes: so the keychain knows the next version too.
for f in "$c/Frameworks"/*.dylib; do codesign --force --sign - "$f"; done
codesign --force --sign - --identifier com.mumecockpit.desktop -r='designated => identifier "com.mumecockpit.desktop"' "$app"
codesign --verify --deep --strict --verbose=2 "$app"

ln -s /Applications "$work/disk/Applications"
dmg="$out/MUME-Cockpit-macos-arm64.dmg"; zip="$out/MUME-Cockpit-macos-arm64.zip"
rm -f "$dmg" "$zip"
ditto -c -k --keepParent "$app" "$zip"
hdiutil create -quiet -volname "MUME Cockpit" -srcfolder "$work/disk" -fs HFS+ -format ULFO "$dmg"
hdiutil verify -quiet "$dmg"
ls -la "$dmg" "$zip"
