#!/bin/bash
# The AppImage: build.sh <the built program> <out.AppImage>. Needs mksquashfs (squashfs-tools), strip, node, cargo.
# The program is built on an old system (old-system.sh); what is done here does not depend on where.
set -e
here=$(cd "$(dirname "$0")" && pwd) root=$(cd "$here/../../../.." && pwd)
program=$(realpath "$1") out=$(realpath -m "$2")
# What starts an AppImage: a small program that needs nothing of the system but fusermount.
RUNTIME=https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64
SUM=2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
curl -fsSL --retry 3 -o "$t/runtime" "$RUNTIME"
echo "$SUM  $t/runtime" | sha256sum -c --quiet
d=$t/AppDir bin=$t/AppDir/usr/bin
mkdir -p "$bin/assets" "$d/usr/share/doc/mumecockpit"
cp "$program" "$bin/mumecockpit"; chmod 755 "$bin/mumecockpit"
# (The functions' names stay, for what an error says.)
strip --strip-debug "$bin/mumecockpit"
# Beside the program, as paint.rs looks for them; the rest of public/ is the web page's.
cp -r "$root"/public/{fonts,map,portraits,tokens} "$bin/assets/"
cp "$root/LICENSE" "$root/THIRD_PARTY_NOTICES.md" "$d/usr/share/doc/mumecockpit/"
node "$here/licences.mjs" "$d/usr/share/doc/mumecockpit/libraries.txt"
cp "$here/mumecockpit.desktop" "$d/"
cp "$root/public/favicon.svg" "$d/mumecockpit.svg"; ln -s mumecockpit.svg "$d/.DirIcon"
ln -s usr/bin/mumecockpit "$d/AppRun"
# The same files give the same package.
date=$(git -C "$root" log -1 --format=%ct)
mksquashfs "$d" "$t/fs" -root-owned -noappend -no-progress -quiet -comp zstd -Xcompression-level 19 -mkfs-time "$date" -all-time "$date"
cat "$t/runtime" "$t/fs" > "$out.new~"
chmod 755 "$out.new~"; mv "$out.new~" "$out"
echo "$out: $(($(stat -c %s "$out") / 1048576)) MB, $(sha256sum "$out" | cut -c1-64)"
