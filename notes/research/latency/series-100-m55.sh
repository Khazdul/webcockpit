#!/bin/bash
# Stage 100 M55 (goal 1): how much the Statistics pane's slide-ins hold the text (M53 proposal C). One build,
# dist-t100 (trial/100); the arm is the trial flag (WC_TRIAL, src/bench100.ts):
#   none   as main: the row's and the card's 200 ms Web Animations on the browser's clock
#   off    st-slide:off, the two slides never start
#   step   st-slide:step, the two handed to the quiet page's 20 Hz steps (quietStep, the shape of a fix on main)
# Clients: chromium (text by S3), firefox (default Firefox, rule W), firefox0 (layout.frame_rate 0, rule W).
# One block per call (run-m55.sh); RUNS is space-separated `client:state.arm[:n]` (n runs, default 1), shuffled within
# the block. Each run: N (80) unprompted sends, then IDLE (60) s at rest (package W, client CPU). States:
#   stats  the Statistics pane shown in a second track of the right dock (inside the default track, 46 cells wide,
#          the dock's whole height: the card and a list of some 30 rows; the other panes as in `still`, so the output
#          pane is 46 cells narrower), weather off, and a kill before every reply (the bench's WC_KILLS: the death
#          line and the XP WC_KILL_LEAD ms before the send, so both slides run when the reply's text arrives; a send
#          every 1.0-1.5 s)
#   still  the still page (the lib's all-on, the Statistics pane off), weather off, sends every 0.3-0.6 s (M52's still)
# The Statistics pane's box must not overlap the output pane (S3 reads the commits over the output pane; a slide's own
# commits would otherwise pass for the text's): the verify's `st.overOut` says it, the reducer checks it.
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M55_PORT:-5510}
[ "$PORT" != 5173 ] || exit 1
series_init "${BLOCK_NAME:-m55}" "$S93/${DIST_NAME:-dist-t100}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-t100} = $(cat "$S93/${DIST_NAME:-dist-t100}.commit" 2>/dev/null) / profile balanced / weather off / idle ${IDLE:-60} s / the machine must be at rest"
SIDE_PANES="character group comm map"
STATS_W=${STATS_W:-46}
eval "$(declare -f state_filter | sed '1s/state_filter/lib_state_filter/')"
eval "$(declare -f state_panes | sed '1s/state_panes/lib_state_panes/')"
state_filter() {
  case $1 in
    stats) echo "$(lib_state_filter all-on) | .panes.statistics.on=true | .layout.floating |= map(select(.id != \"statistics\")) | .layout.docks.right.tracks += [{\"size\":$STATS_W,\"items\":[{\"id\":\"statistics\",\"desired\":24}]}]";;
    *) lib_state_filter "$1";;
  esac
}
# The header's `panes` (the .wc-pane elements with a width, in DOM order).
state_panes() { case $1 in stats) echo "${ST_PANES:-character,group,comm,map,statistics}";; *) lib_state_panes "$1";; esac; }
# The verify: the lib's, then q (the quiet page's counters, as M52) and st (the Statistics pane: its state, kills,
# rows in the DOM, the card's mob, its box and whether it overlaps the output pane, its animations' play states) and
# t100 (the trial's counters; `t` the slides' start times as t0 + gaps in tenths of a ms, as M51's stepT).
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const an = document.getAnimations(); const ps = (l) => l.reduce((o, a) => ((o[a.playState] = (o[a.playState] ?? 0) + 1), o), {}); const sr = document.querySelector('.wc-st'); const ob = document.querySelector('.wc-output')?.getBoundingClientRect(); const st = sr ? (() => { const b = sr.getBoundingClientRect(); return { state: sr.dataset.state ?? null, count: sr.querySelector('.wc-st-count')?.textContent ?? null, rows: sr.querySelectorAll('.wc-st-row:not(.wc-st-probe)').length, mob: sr.querySelector('.wc-st-mob')?.textContent ?? null, rect: [b.left, b.top, b.width, b.height].map(Math.round), overOut: ob ? b.width > 0 && b.left < ob.right && b.right > ob.left && b.top < ob.bottom && b.bottom > ob.top : null, anims: ps(an.filter((a) => sr.contains(a.effect?.target ?? null))) }; })() : null; const T = window.__wcTrial100; const t100 = T ? { flags: T.flags, mode: T.mode, started: T.started, skipped: T.skipped, paused: T.paused, quietTracked: T.quietTracked, done: T.done, cancelled: T.cancelled, kills: T.kills, durs: T.durs.slice(-12).join(','), durMax: T.durs.length ? Math.max(...T.durs) : null, durMin: T.durs.length ? Math.min(...T.durs) : null, n: T.t.length, t0: T.t[0] ?? null, d: T.t.slice(1).map((x, i) => x - T.t[i]).join(',') } : null; return { ...base, st, t100, q: { quietClock: document.documentElement.dataset.wcQuietClock ?? null, anims: an.length, trialLS: localStorage.getItem('wc-trial'), quiet: window.__wcQuiet ? { at: performance.now(), steps: window.__wcQuiet.steps(), adopts: window.__wcQuiet.adopts(), tests: window.__wcQuiet.tests(), stepped: window.__wcQuiet.stepped() } : null } };"
N=${N:-80}
IDLE=${IDLE:-60}
B="WC_WEATHER=off~WC_GMCP=vitals~WC_IDLE=$IDLE"
# state.arm -> pane state | extra KEY=VALUE (~-joined)
st() {
  local s=${1%%.*} a=${1#*.} t
  case $a in none) t=;; off) t=st-slide:off;; step) t=st-slide:step;; *) echo "unknown arm $a" >&2; return 1;; esac
  case $s in
    stats) echo "stats|$B~WC_KILLS=1${t:+~WC_TRIAL=$t}";;
    still) echo "all-on|$B${t:+~WC_TRIAL=$t}";;
    *) echo "unknown state $s" >&2; return 1;;
  esac
}
# The lib's time per run counts a send every 0.45 s; with kills a send takes WC_KILL_LEAD + WC_KILL_GAP (0.53 + 0.70 s
# on average) and the warm-up has 4.4 s of kills more.
eval "$(declare -f plan_seconds | sed '1s/plan_seconds/lib_plan_seconds/')"
plan_seconds() {
  local t e f; t=$(lib_plan_seconds)
  for e in "${PLAN[@]}"; do IFS=$'\t' read -r -a f <<< "$e"; case "$e" in *$'\t'WC_KILLS=1*) t=$((t + f[3] * (${KILL_LEAD:-530} + ${KILL_GAP:-700} - 450) / 1000 + 5));; esac; done
  echo "$t"
}
entries=()
for spec in $RUNS; do
  IFS=: read -r c s n <<< "$spec"
  v=$(st "$s") || exit 1
  for i in $(seq "${n:-1}"); do entries+=("$c|$s|$i|${v%%|*}|${v#*|}"); done
done
while IFS='|' read -r c s i ps kv; do
  IFS='~' read -r -a kvs <<< "$kv"
  plan "$BLOCK_NAME r$i $c $s" "$c" "$ps" "$N" "${kvs[@]}"
done < <(printf '%s\n' "${entries[@]}" | shuf)
series_run
