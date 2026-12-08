#!/bin/bash
# Stage 100 M58 (review r20 F3): the Statistics list's overlay scrollbar. On each kill `toBottom()` writes the list's
# scrollTop, and Firefox's GTK overlay scrollbar shows itself and fades: about 400 ms of 60 Hz repaints at the pane's
# right edge, which keeps default Firefox's compositor observing vsync when the next reply's text comes. One build,
# s100/dist-s100 (trial/100s: feat/100-stats-step + TRIAL100S + the M55b tools); the arm is the label's suffix:
#   none   as feat/100-stats-step: the thumb colour always
#   quiet  WC_TRIAL=st-bar:quiet (src/bench100s.ts): the thumb transparent while the list is pinned, the output pane's
#          pattern (ADR 0044 rule 2)
#   hide   WC_TRIAL=st-bar:hide: as quiet, and no scrollbar at all while pinned (scrollbar-width none); not in run-m58.sh's
#          blocks (the smoke found that quiet keeps the bursts), for a swap or a smoke
#   nobar  the Firefox pref widget.gtk.overlay-scrollbars.enabled false (WC_PREFS, in the profile's user.js): classic
#          scrollbars, nothing to flash; the ceiling (Firefox only)
# RUNS is space-separated `client:arm`, run IN THAT ORDER (the ABBA-ish order is run-m58.sh's); labels `stats.arm`.
# Clients: chromium (text by S3), firefox (default Firefox, rule W), firefox0 (layout.frame_rate 0, rule W). Each
# run: KILL_WARM (30) kills in the warm-up so the list overflows its view before the first send (WC_KILL_WARM), then
# N (80) sends with a kill WC_KILL_LEAD (530) ms before every reply (WC_KILLS), IDLE (30) s at rest, the probe kill
# (WC_KILL_PROBE), the end verify. State `stats` as M55b (series-100-m55b.sh): the Statistics pane in a second track
# of the right dock (46 cells), weather off. Each Firefox run's user.js pref lines are copied to <dump>.prefs.
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M58_PORT:-5514}
[ "$PORT" != 5173 ] || exit 1
DIST_NAME=${DIST_NAME:-dist-s100}
series_init "${BLOCK_NAME:-m58}" "$S93/$DIST_NAME" v13
SERIES_NOTE="${NOTE:+$NOTE / }$DIST_NAME = $(cat "$S93/$DIST_NAME.commit" 2>/dev/null) / profile balanced / weather off / kill warm-up ${KILL_WARM:-30} / idle ${IDLE:-30} s / the machine must be at rest"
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
# The run, with a watcher that copies the pref lines of the bench's user.js (in $WC_TMP/commit-bench-*/profile until
# the run's cleanup) next to the dump (as series-99-m52.sh). At most 40 s, 4 times a second.
eval "$(declare -f run | sed '1s/run/lib_run/')"
run() {
  local name w=; name=$(echo "$1" | tr ' /' '__')
  case $2 in firefox*)
    ( for _ in $(seq 160); do
        f=$(ls "$WC_TMP"/commit-bench-*/profile/user.js 2>/dev/null | head -1)
        if [ -n "$f" ]; then { echo "user.js $f"; grep -E 'overlay-scrollbars|frame_rate' "$f" || echo "(neither pref)"; } > "$DUMPS/$name.prefs"; exit 0; fi
        sleep 0.25
      done; echo "user.js not seen" > "$DUMPS/$name.prefs" ) &
    w=$!;;
  esac
  lib_run "$@"
  [ -z "$w" ] || wait "$w"
}
# The verify: the lib's, then st (the Statistics pane: state, kill count, rows in the DOM, its box, overOut), sc (the
# list: its classes, its computed scrollbar-color and the rows' space's, scrollTop, scrollHeight, clientHeight, its
# box; pinned = within 2 px of the bottom), t100s (window.__wcTrial100s: arm, class changes) and q (the quiet page;
# localStorage 'wc-trial').
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const sr = document.querySelector('.wc-st'); const ob = document.querySelector('.wc-output')?.getBoundingClientRect(); const box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); }; const st = sr ? (() => { const b = sr.getBoundingClientRect(); return { state: sr.dataset.state ?? null, count: sr.querySelector('.wc-st-count')?.textContent ?? null, rows: sr.querySelectorAll('.wc-st-row:not(.wc-st-probe)').length, rect: box(sr), overOut: ob ? b.width > 0 && b.left < ob.right && b.right > ob.left && b.top < ob.bottom && b.bottom > ob.top : null }; })() : null; const s = sr?.querySelector('.wc-st-scroll'); const sp = s?.querySelector('.wc-st-space'); const sc = s ? { cls: s.className, bar: getComputedStyle(s).scrollbarColor, spaceBar: sp ? getComputedStyle(sp).scrollbarColor : null, width: getComputedStyle(s).scrollbarWidth, top: Math.round(s.scrollTop), sh: s.scrollHeight, ch: s.clientHeight, pinned: s.scrollHeight - s.clientHeight - s.scrollTop <= 2, rect: box(s) } : null; return { ...base, st, sc, t100s: window.__wcTrial100s ?? null, t100: window.__wcTrial100 ? 'PRESENT' : null, q: { quietClock: document.documentElement.dataset.wcQuietClock ?? null, trialLS: localStorage.getItem('wc-trial'), quiet: window.__wcQuiet ? { steps: window.__wcQuiet.steps(), adopts: window.__wcQuiet.adopts(), tests: window.__wcQuiet.tests() } : null } };"
N=${N:-80}
IDLE=${IDLE:-30}
KILL_WARM=${KILL_WARM:-30}
B="WC_WEATHER=off~WC_GMCP=vitals~WC_IDLE=$IDLE~WC_KILLS=1~WC_KILL_WARM=$KILL_WARM~WC_KILL_PROBE=${KILL_PROBE:-570}"
arm_kv() {
  case $1 in
    none) echo "$B";;
    quiet) echo "$B~WC_TRIAL=st-bar:quiet";;
    hide) echo "$B~WC_TRIAL=st-bar:hide";;
    nobar) echo "$B~WC_PREFS={\"widget.gtk.overlay-scrollbars.enabled\":false}";;
    *) echo "unknown arm $1" >&2; return 1;;
  esac
}
# The lib's time per run counts a send every 0.45 s; with kills a send takes WC_KILL_LEAD + WC_KILL_GAP (0.53 + 0.70 s
# on average), the warm-up 2 s + 1.2 s a kill more than the lib's, the probe under a second.
eval "$(declare -f plan_seconds | sed '1s/plan_seconds/lib_plan_seconds/')"
plan_seconds() {
  local t e f; t=$(lib_plan_seconds)
  for e in "${PLAN[@]}"; do IFS=$'\t' read -r -a f <<< "$e"; case "$e" in *$'\t'WC_KILLS=1*) t=$((t + f[3] * (${KILL_LEAD:-530} + ${KILL_GAP:-700} - 450) / 1000 + 3 + KILL_WARM * 12 / 10));; esac; done
  echo "$t"
}
declare -A seen
for spec in $RUNS; do
  IFS=: read -r c a <<< "$spec"
  seen[$c.$a]=$(( ${seen[$c.$a]:-0} + 1 ))
  [ "$a" != nobar ] || [ "$c" = firefox ] || { echo "nobar is for default Firefox only ($spec)" >&2; exit 1; }
  kv=$(arm_kv "$a") || exit 1
  IFS='~' read -r -a kvs <<< "$kv"
  plan "$BLOCK_NAME r${seen[$c.$a]} $c stats.$a" "$c" stats "$N" "${kvs[@]}"
done
series_run
