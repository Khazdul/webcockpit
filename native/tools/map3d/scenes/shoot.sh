#!/bin/bash
# The fixed scenes, JPG 1600 wide: shoot.sh <worktree> <outfolder> [name|group 1..6 ...]   (a group at a time: none takes over a minute; none named: all, some minutes)
# STYLE=flat: Flat instead of the Landscape. FINE=0..4: Low .. Extreme (2, High, when nothing is said). One look.mjs at a time for everybody: /tmp/readable-look.lock.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tree=$(cd "$1" && pwd); mkdir -p "$2"; out=$(cd "$2" && pwd); shift 2
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
node "$here/scenes.mjs" shots "$tree" "${STYLE:-land}" "${FINE:-2}" "$@" > "$tmp/shots.json"
flock /tmp/readable-look.lock node "$tree/native/tools/map3d/look.mjs" "$tmp" "$tmp/shots.json" | cut -c1-220
for f in "$tmp"/*.png; do magick "$f" -resize 1600x -quality 90 "$out/$(basename "$f" .png).jpg"; done
ls "$tmp"/*.png | wc -l
