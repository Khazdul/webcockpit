#!/bin/bash
# Stage 93, block M3: what about the map's canvas costs default Firefox its 20 ms, and the
# output flush in the message task (verified). The trial build (branch trial/93-map,
# dist-trial1); without flags it behaves as main. Quiet page, unprompted, text + Char.Vitals.
#   css-hidden / css-none / css-layer / css-contain: the map's canvas hidden, removed from
#   layout, on its own layer, or its pane contained (WC_CSS on the unflagged build).
#   out-task: the output flush in the message task. out+panes: the side panes too.
. "$(dirname "$0")/series-93-lib.sh"
series_init m3 "$S93/dist-trial1"
export WC_GMCP=vitals
N=${N:-120}
for r in 1 2; do
  entries=(
    "kitty|-|"
    "firefox|base|" "firefox0|base|" "chromium|base|"
    "firefox|out-task|WC_TRIAL=out-task" "firefox0|out-task|WC_TRIAL=out-task" "chromium|out-task|WC_TRIAL=out-task"
    "firefox|out+panes|WC_TRIAL=out-task,panes-task" "firefox0|out+panes|WC_TRIAL=out-task,panes-task" "chromium|out+panes|WC_TRIAL=out-task,panes-task"
    "firefox|css-hidden|WC_CSS=.wc-map-canvas{visibility:hidden}"
    "firefox|css-none|WC_CSS=.wc-map-canvas{display:none}"
    "firefox|css-layer|WC_CSS=.wc-map-canvas{will-change:transform}"
    "firefox|css-contain|WC_CSS=.wc-pane-map{contain:strict}"
  )
  while IFS='|' read -r c s kv; do
    if [ "$c" = kitty ]; then plan "M3 r$r kitty" kitty - "$N"; else plan "M3 r$r $c $s" "$c" all-on "$N" ${kv:+"$kv"}; fi
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
series_run
