#!/bin/bash
# For blind judges: sheet.sh <outfolder> <folder> <folder> <folder> [name|group ...]: each scene's three pictures beside each other as A, B, C in an order of chance; which is which: <outfolder>/../KEY-<outfolder's name>.txt.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$1; dirs=("$2" "$3" "$4"); shift 4; mkdir -p "$out"
key="$(cd "$out/.." && pwd)/KEY-$(basename "$out").txt"; touch "$key"
for n in $(node "$here/scenes.mjs" names "$@"); do
  for d in "${dirs[@]}"; do [ -e "$d/$n.jpg" ] || { echo "no $d/$n.jpg"; continue 2; }; done
  mapfile -t o < <(shuf -e "${dirs[@]}")
  magick montage -label A "${o[0]}/$n.jpg" -label B "${o[1]}/$n.jpg" -label C "${o[2]}/$n.jpg" -tile 3x1 -geometry 1200x+8+8 -pointsize 34 -background '#202020' -fill white -quality 88 "$out/$n.jpg"
  sed -i "/^$n:/d" "$key"; echo "$n: A=$(basename "${o[0]}") B=$(basename "${o[1]}") C=$(basename "${o[2]}")" >> "$key"
done
