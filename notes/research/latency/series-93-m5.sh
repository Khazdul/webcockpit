#!/bin/bash
# Stage 93, block M5: map-2d against the base where the reply moves the map (Room.Info with
# every reply, as walking does), and after a command in all three browsers.
# Scenes: um = quiet, unprompted, the map moves; cm = quiet, after a command, the map moves;
# ct = quiet, after a command, text only; dm = the default page (weather and blink on), unprompted, the map moves;
# ut = quiet, unprompted, text only (map-2d again, and with the character card's noise texture off).
. "$(dirname "$0")/series-93-lib.sh"
series_init m5 "$S93/dist-trial2"
N=${N:-120}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
for r in 1 2; do
  entries=("kitty|ut|-|WC_GMCP=vitals" "kitty|ct|-|WC_GMCP=vitals~$CMD")
  for f in base map-2d; do
    t=$([ $f = base ] || echo "~WC_TRIAL=$f")
    for c in firefox firefox0 chromium; do
      entries+=("$c|um $f|all-on|WC_GMCP=1$t" "$c|cm $f|all-on|WC_GMCP=1~$CMD$t" "$c|ct $f|all-on|WC_GMCP=vitals~$CMD$t")
    done
    for c in firefox chromium; do entries+=("$c|dm $f|-|WC_GMCP=1$t"); done
  done
  entries+=("firefox|ut map-2d|all-on|WC_GMCP=vitals~WC_TRIAL=map-2d" "firefox|ut map-2d nonoise|all-on|WC_GMCP=vitals~WC_TRIAL=map-2d~WC_CSS=.wc-cc-fg{--noise:none;background-image:none !important}")
  while IFS='|' read -r c l s kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "M5 r$r $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
series_run
