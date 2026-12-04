#!/bin/bash
# Stage 93, block M6 (asked for by the method review, r3-method.md):
#   R1: the caret's blink on, weather off (bu = unprompted text only, bm = unprompted, map moves), base and map-2d.
#   The map's own picture with map-2d: the worker draws at once instead of in its rAF (map-2d,map-timeout), scene um.
. "$(dirname "$0")/series-93-lib.sh"
series_init m6 "$S93/dist-trial2"
N=${N:-120}
for r in 1 2; do
  entries=("kitty|ut|-|WC_GMCP=vitals")
  for f in base map-2d; do
    t=$([ $f = base ] || echo "~WC_TRIAL=$f")
    entries+=("firefox|bu $f|all-on|WC_GMCP=vitals~WC_BLINK=on$t" "firefox|bm $f|all-on|WC_GMCP=1~WC_BLINK=on$t")
  done
  for c in firefox firefox0 chromium; do
    entries+=("$c|um map-2d|all-on|WC_GMCP=1~WC_TRIAL=map-2d" "$c|um map-2d+timeout|all-on|WC_GMCP=1~WC_TRIAL=map-2d,map-timeout")
  done
  while IFS='|' read -r c l s kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "M6 r$r $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
series_run
