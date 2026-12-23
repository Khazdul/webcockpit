#!/usr/bin/env bash
# What is given out for Windows, from a built program (Git's bash, with Inno Setup 6 and 7-Zip as GitHub has them):
#   build.sh <mumecockpit.exe> <out folder>
# MUME-Cockpit-<version>-setup.exe, and MUME-Cockpit-<version>-windows-x86_64.zip: what the app updates itself with.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../../../.." && pwd)
program=$(realpath "$1"); mkdir -p "$2"; out=$(cd "$2" && pwd)
version=$("$program" --version | tr -d '\r\n'); [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "no version: $version"; exit 1; }
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
node "$(cygpath -m "$here")/../../linux/package/licences.mjs" "$(cygpath -m "$t")/libraries.txt" x86_64-pc-windows-msvc
angle=$(ls "$HOME"/.cargo/registry/src/*/mozangle-*/LICENSE | tail -1)
w() { cygpath -aw "$1"; }
MSYS2_ARG_CONV_EXCL='*' '/c/Program Files (x86)/Inno Setup 6/ISCC.exe' /Q "/DVersion=$version" "/DProgram=$(w "$program")" "/DAngle=$(w "$angle")" "/DLibraries=$(w "$t/libraries.txt")" "/O$(w "$out")" "$(w "$here/setup.iss")"
mkdir -p "$t/zip/assets-$version"
cp "$program" "$t/zip/mumecockpit.exe"
cp -r "$root"/public/{fonts,map,portraits,tokens} "$t/zip/assets-$version/"
zip="$out/MUME-Cockpit-$version-windows-x86_64.zip"; rm -f "$zip"
(cd "$t/zip" && 7z a -bso0 -mx=9 "$(w "$zip")" mumecockpit.exe "assets-$version")
ls -l "$out"
