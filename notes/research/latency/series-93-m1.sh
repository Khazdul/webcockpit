#!/bin/bash
# Stage 93, block M1: which side pane costs default Firefox its wait.
# The quiet page (weather and blink off), text without a map change (Char.Vitals only),
# unprompted, 120 sends, the production build on 5412. Firefox and Firefox with
# layout.frame_rate 0 in six pane states, Chromium with all panes on and off, kitty once;
# two rounds, each in its own shuffled order.
#
#   bash series-93-m1.sh          the series (mains, unlocked; dims the screen, goes to workspace 9)
#   DRY=1 bash series-93-m1.sh    the planned runs only
#
# Results: ~/.cache/webcockpit-latency/s93/m1.txt, dumps and logs in .../s93/m1/
# Read with: node review/scripts/r5text.mjs ~/.cache/webcockpit-latency/s93/m1/
. "$(dirname "$0")/series-93-lib.sh"
series_init m1 "$S93/dist-base"
export WC_GMCP=vitals
N=${N:-120}
STATES="all-on all-off minus-character minus-group minus-comm minus-map"
for r in 1 2; do
  entries=("kitty -" "chromium all-on" "chromium all-off")
  for c in firefox firefox0; do for s in $STATES; do entries+=("$c $s"); done; done
  while read -r c s; do
    if [ "$s" = - ]; then plan "M1 r$r $c" "$c" - "$N"; else plan "M1 r$r $c $s" "$c" "$s" "$N"; fi
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
series_run
