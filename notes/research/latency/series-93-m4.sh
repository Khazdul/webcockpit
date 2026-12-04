#!/bin/bash
# Stage 93, block M4: the map shown without the placeholder canvas (trial build 2, dist-trial2).
#   map-bitmap: the worker's frames into a bitmaprenderer canvas. map-2d: into a 2D canvas.
#   map-img: as PNG into an <img> (diagnostic). map-mainwebgl: WebGL on the page's own canvas, no worker.
#   warm: a compositor-only animation kept alive (idea 12's probe), on the unflagged build.
# Scenes: quiet unprompted (u), quiet after a command (c), the default page unprompted (d: weather and blink on).
. "$(dirname "$0")/series-93-lib.sh"
series_init m4 "$S93/dist-trial2"
export WC_GMCP=vitals
N=${N:-120}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
WARMCSS='WC_CSS=body::after{content:"";position:fixed;left:0;top:0;width:1px;height:1px;will-change:transform;animation:wk93 1s linear infinite}@keyframes wk93{to{transform:translateX(1px)}}'
for r in 1 2; do
  entries=("kitty|u|-|" "kitty|c|-|$CMD")
  for f in base map-bitmap map-2d map-img map-mainwebgl; do entries+=("firefox|u $f|all-on|$([ $f = base ] || echo WC_TRIAL=$f)"); done
  for c in firefox0 chromium; do for f in base map-bitmap map-2d; do entries+=("$c|u $f|all-on|$([ $f = base ] || echo WC_TRIAL=$f)"); done; done
  for f in base map-bitmap map-2d; do entries+=("firefox|c $f|all-on|$CMD$([ $f = base ] || echo "~WC_TRIAL=$f")"); done
  entries+=("firefox|c map-off|minus-map|$CMD" "firefox|u warm|all-on|$WARMCSS")
  for f in base map-bitmap; do entries+=("firefox|d $f|-|$([ $f = base ] || echo WC_TRIAL=$f)"); done
  entries+=("firefox0|d base|-|" "firefox0|d map-bitmap|-|WC_TRIAL=map-bitmap")
  while IFS='|' read -r c l s kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "M4 r$r $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
series_run
