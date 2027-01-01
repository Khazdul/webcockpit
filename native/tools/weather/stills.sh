#!/bin/bash
# stills.sh <folder> <picture ...>: stills of the zones' scenery, large, and all of them on one sheet: stills.sh ~/x shire-open shire-open-2-night shire-water-dusk ... (names: shots.mjs).
# WHOLE=1: the window as it is played in, with a page of text and the dock. A few seconds for ten.
here=$(cd "$(dirname "$0")" && pwd) out=$(realpath -m "$1"); shift; mkdir -p "$out"
node "$here/shots.mjs" "$@" | node -e 'const s = JSON.parse(require("fs").readFileSync(0)); for (const v of Object.values(s)) { delete v.film; if (process.env.WHOLE) Object.assign(v, { bare: false, size: [1716, 1056] }), delete v.panes; } console.log(JSON.stringify(s))' > "$out/shots.json"
[ -s "$out/shots.json" ] || exit 1
"$here/../measure.sh" wait
cd "$here/../.." && node tools/sky-sheet.mjs "$out/shots.json" "$out" --over tools/weather/text.png | cut -c1-190
cd "$out" && rm -f shots.json
all=(); for n in "$@"; do f=$n.png; [ -n "$WHOLE" ] || { magick "$n.png" -crop 1440x800+1120+640 +repage "$n.jpg"; f=$n.jpg; }; all+=("$f"); done
magick montage "${all[@]}" -tile 2x -geometry 1000x+4+4 sheet.jpg && echo "$out/sheet.jpg"
