#!/bin/bash
# Stage 97 M40 (lead 3): the quiet page under layout.frame_rate 0. Each run: 80 sends (unprompted, Char.Vitals), then
# WC_IDLE s with nothing sent: the idle phase's package watts (RAPL) and the client's CPU are the state's cost.
# Build: dist-q97 (trial/97q = bench/97-main + TRIAL97Q flags tm-warn:N, q-mark, q-pulse:MS); bench: this checkout's
# commit-bench.mjs (+ WC_GROUP_HZ). Weather off, balanced, the machine at rest. STATES picks the states (see below),
# CLIENTS the browsers (firefox0 firefox), ROUNDS the rounds (each shuffled).
. "$(dirname "$0")/series-93-lib.sh"
series_init "${BLOCK_NAME:-m40}" "$S93/${DIST_NAME:-dist-q97}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-q97} = trial/97q $(cd "$REPO" && git rev-parse --short HEAD) / profile balanced / weather off / idle ${IDLE:-60} s / the machine must be at rest"
SIDE_PANES="character group comm map"
# Pane states: the lib's, and tm (+ the Timers pane), tmp (+ the Timers pane with the Pulse signal).
eval "$(declare -f state_filter | sed '1s/state_filter/lib_state_filter/')"
eval "$(declare -f state_panes | sed '1s/state_panes/lib_state_panes/')"
state_filter() { case $1 in tm) echo "$(lib_state_filter all-on) | .panes.timers.on=true";; tmp) echo "$(lib_state_filter all-on) | .panes.timers.on=true | .timers.signal=\"pulse\"";; *) lib_state_filter "$1";; esac; }
state_panes() { case $1 in tm|tmp) echo "${TM_PANES:-character,timers,group,comm,map}";; *) lib_state_panes "$1";; esac; }
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const an = document.getAnimations(); return { ...base, q: { anims: an.length, running: an.filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty || '?').slice(0, 12), pulseAnims: an.filter((a) => (a.animationName || '').startsWith('wc-tm-pulse')).length, pulsing: document.querySelectorAll('.is-pulse').length, tmRows: document.querySelectorAll('.wc-tm-chip, .wc-tm-rc').length, stepper: window.__wcTrial97q?.ticks ?? null, gp: window.__wcTrial97gp ?? null, trialLS: localStorage.getItem('wc-trial') } };"
N=${N:-80}
IDLE=${IDLE:-60}
B="WC_WEATHER=off~WC_GMCP=vitals~WC_IDLE=$IDLE"
# state -> pane state | extra KEY=VALUE (~-joined)
st() {
  case $1 in
    still) echo "all-on|";;                                   # the still page: the clock not synced (no ring timer)
    clock) echo "all-on|WC_CLOCK=day";;                       # 4: the default idle page, the clock ring stepping
    tmempty) echo "tm|";;                                     # the Timers pane on, no timer (its layout)
    timers) echo "tm|WC_STONES=1";;                           # 1: four spell timers counting down (1 Hz)
    pulse) echo "tmp|WC_STONES=1~WC_TRIAL=tm-warn:100000";;   # 2: the same, every timer pulsing
    group) echo "all-on|WC_GROUP_HZ=${GROUP_HZ:-3}";;         # 3: a group-mate's vitals 3 times a second
    mark) echo "all-on|WC_TRIAL=q-mark";;                     # 5: a blinking script mark on the map
    # fix candidates
    pulse-t100) echo "tmp|WC_STONES=1~WC_TRIAL=tm-warn:100000,q-pulse:100";;
    pulse-t50) echo "tmp|WC_STONES=1~WC_TRIAL=tm-warn:100000,q-pulse:50";;
    pulse-steps) echo "tmp|WC_STONES=1~WC_TRIAL=tm-warn:100000~WC_CSS=.is-pulse .wc-tm-fill,.is-pulse .wc-ring-arc,.is-pulse .wc-tm-ic,.is-pulse .wc-tm-ii{animation-timing-function:steps(7)!important}";;
    group-notrans) echo "all-on|WC_GROUP_HZ=${GROUP_HZ:-3}~WC_CSS=.wc-gp-fill{transition:none!important}";;
    group-t50) echo "all-on|WC_GROUP_HZ=${GROUP_HZ:-3}~WC_TRIAL=q-gp:50";;
    group-steps) echo "all-on|WC_GROUP_HZ=${GROUP_HZ:-3}~WC_CSS=.wc-gp-fill{transition-timing-function:steps(4)!important}";;
    *) echo "unknown state $1" >&2; return 1;;
  esac
}
for r in ${ROUNDS:-1 2}; do
  entries=()
  for c in ${CLIENTS:-firefox0}; do
    for s in ${STATES:-still clock tmempty timers pulse group mark}; do
      v=$(st "$s") || exit 1
      x=${v#*|}
      entries+=("$c|$s|${v%%|*}|$B${x:+~$x}")
    done
  done
  for e in "${ENTRIES_EXTRA[@]}"; do entries+=("$e"); done
  while IFS='|' read -r c s ps kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "${BLOCK_NAME:-M40} r$r $c $s" "$c" "$ps" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
series_run
