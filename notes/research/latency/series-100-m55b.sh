#!/bin/bash
# Stage 100 M55b (goal 1, the final series of the fix, review r20 F7): the Statistics pane's slide-ins against the
# text, main against the fix. Two builds, one a block (run-m55b.sh), the arm is the build:
#   main   s100/dist-m100, bench/100-main (main + the M55 bench tools): the row's and the card's 200 ms Web Animations
#          on the browser's clock
#   feat   s100/dist-f100, bench/100-feat (feat/100-stats-step + the same tools): the two handed to the quiet page's
#          20 Hz steps in Blink only (ADR 0200), on the browser's clock in Gecko
# Neither build has the trial code (no window.__wcTrial100), so the verify reads what main has: the quiet page's
# counters (window.__wcQuiet adopts/steps) and, in the end verify, the pane's animations WC_KILL_PROBE ms after one
# kill more (the bench's probe, after the idle phase: 'paused' = stepped by the quiet page, 'running' = the browser's
# clock), the pane's kill count and rows from the DOM, and whether its box overlaps the output pane.
# Clients: chromium (text by S3), firefox (default Firefox, rule W), firefox0 (layout.frame_rate 0, rule W).
# ARM=main|feat and DIST_NAME=dist-m100|dist-f100 per block; RUNS is space-separated `client:state[:n]` (n runs,
# default 1), shuffled within the block; labels `state.arm` (stats.main, still.feat, ...). Each run: N (80) unprompted
# sends, then IDLE (60) s at rest (package W, client CPU). States as M55 (series-100-m55.sh):
#   stats  the Statistics pane in a second track of the right dock (46 cells), weather off, a kill WC_KILL_LEAD
#          (530) ms before every reply (WC_KILLS), a send every 1.0-1.5 s; the probe kill at the end (WC_KILL_PROBE)
#   still  the still page (the lib's all-on, no Statistics pane), weather off, sends every 0.3-0.6 s, no kills
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M55B_PORT:-5511}
[ "$PORT" != 5173 ] || exit 1
ARM=${ARM:?ARM=main or feat}
case $ARM in main) want=dist-m100;; feat) want=dist-f100;; *) echo "unknown arm $ARM" >&2; exit 1;; esac
DIST_NAME=${DIST_NAME:-$want}
[ "$DIST_NAME" = "$want" ] || [ -n "$SMOKE" ] || { echo "arm $ARM wants $want, not $DIST_NAME" >&2; exit 1; }
series_init "${BLOCK_NAME:-m55b}" "$S93/$DIST_NAME" v13
SERIES_NOTE="${NOTE:+$NOTE / }arm $ARM: $DIST_NAME = $(cat "$S93/$DIST_NAME.commit" 2>/dev/null) / profile balanced / weather off / idle ${IDLE:-60} s / the machine must be at rest"
STATS_W=${STATS_W:-46}
eval "$(declare -f state_filter | sed '1s/state_filter/lib_state_filter/')"
eval "$(declare -f state_panes | sed '1s/state_panes/lib_state_panes/')"
state_filter() {
  case $1 in
    stats) echo "$(lib_state_filter all-on) | .panes.statistics.on=true | .layout.floating |= map(select(.id != \"statistics\")) | .layout.docks.right.tracks += [{\"size\":$STATS_W,\"items\":[{\"id\":\"statistics\",\"desired\":24}]}]";;
    *) lib_state_filter "$1";;
  esac
}
state_panes() { case $1 in stats) echo "${ST_PANES:-character,group,comm,map,statistics}";; *) lib_state_panes "$1";; esac; }
# The verify: the lib's, then st (the Statistics pane: state, kill count, rows in the DOM, the card's mob, its box,
# overOut, and its animations: `anims` play-state counts, `play` each one's state and currentTime in ms) and q (the
# quiet page: clock, tests, adopts, steps, stepped; localStorage 'wc-trial', which must be empty).
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const an = document.getAnimations(); const ps = (l) => l.reduce((o, a) => ((o[a.playState] = (o[a.playState] ?? 0) + 1), o), {}); const sr = document.querySelector('.wc-st'); const ob = document.querySelector('.wc-output')?.getBoundingClientRect(); const st = sr ? (() => { const b = sr.getBoundingClientRect(); const mine = an.filter((a) => sr.contains(a.effect?.target ?? null)); return { state: sr.dataset.state ?? null, count: sr.querySelector('.wc-st-count')?.textContent ?? null, rows: sr.querySelectorAll('.wc-st-row:not(.wc-st-probe)').length, mob: sr.querySelector('.wc-st-mob')?.textContent ?? null, rect: [b.left, b.top, b.width, b.height].map(Math.round), overOut: ob ? b.width > 0 && b.left < ob.right && b.right > ob.left && b.top < ob.bottom && b.bottom > ob.top : null, anims: ps(mine), play: mine.map((a) => a.playState[0] + (a.currentTime === null ? '-' : Math.round(Number(a.currentTime)))).join(',') }; })() : null; return { ...base, st, t100: window.__wcTrial100 ? 'PRESENT' : null, q: { quietClock: document.documentElement.dataset.wcQuietClock ?? null, anims: an.length, trialLS: localStorage.getItem('wc-trial'), quiet: window.__wcQuiet ? { at: performance.now(), steps: window.__wcQuiet.steps(), adopts: window.__wcQuiet.adopts(), tests: window.__wcQuiet.tests(), stepped: window.__wcQuiet.stepped() } : null } };"
N=${N:-80}
IDLE=${IDLE:-60}
B="WC_WEATHER=off~WC_GMCP=vitals~WC_IDLE=$IDLE"
st() {
  case $1 in
    stats) echo "stats|$B~WC_KILLS=1~WC_KILL_PROBE=${KILL_PROBE:-570}";;
    still) echo "all-on|$B";;
    *) echo "unknown state $1" >&2; return 1;;
  esac
}
# The lib's time per run counts a send every 0.45 s; with kills a send takes WC_KILL_LEAD + WC_KILL_GAP (0.53 + 0.70 s
# on average), the warm-up has 4.4 s of kills more, the probe under a second.
eval "$(declare -f plan_seconds | sed '1s/plan_seconds/lib_plan_seconds/')"
plan_seconds() {
  local t e f; t=$(lib_plan_seconds)
  for e in "${PLAN[@]}"; do IFS=$'\t' read -r -a f <<< "$e"; case "$e" in *$'\t'WC_KILLS=1*) t=$((t + f[3] * (${KILL_LEAD:-530} + ${KILL_GAP:-700} - 450) / 1000 + 6));; esac; done
  echo "$t"
}
entries=()
for spec in $RUNS; do
  IFS=: read -r c s n <<< "$spec"
  v=$(st "$s") || exit 1
  for i in $(seq "${n:-1}"); do entries+=("$c|$s.$ARM|$i|${v%%|*}|${v#*|}"); done
done
while IFS='|' read -r c s i ps kv; do
  IFS='~' read -r -a kvs <<< "$kv"
  plan "$BLOCK_NAME r$i $c $s" "$c" "$ps" "$N" "${kvs[@]}"
done < <(printf '%s\n' "${entries[@]}" | shuf)
series_run
