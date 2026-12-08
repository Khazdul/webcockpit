#!/bin/bash
# Stage 98 M46 (goal 4): series-98-m43.sh with QALL=1 adding the trial flag `q-all` (trial/98q: the quiet page steps
# in every mode) to every run's WC_TRIAL, so one build (dist-q98) serves both arms. Otherwise as M43:
# Stage 98 M43 (goal 2): the quiet page on two builds that differ only by ADR 0197 (the timers' pulse and the group fills
# stepped at 20 Hz in 'asap'). Each run: 80 unprompted sends (Char.Vitals; the text's figures), then WC_IDLE s with nothing
# sent: the idle phase's package W (RAPL) and client CPU are the state's cost (as M40, series-97-m40.sh).
# Builds: dist-m98 = bench/98-main, dist-f98 = bench/98-feat (main / feat/98-quiet-page + BENCH95, BENCH96, BENCH98); pick
# with DIST_NAME and TRIAL_BRANCH. Weather off, balanced, the clock not synced, the machine at rest.
# STATES picks the states (still pulse group), CLIENTS the browsers (firefox0 firefox chromium), ROUNDS the rounds (shuffled).
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M46_PORT:-5496}
[ "$PORT" != 5173 ] || exit 1
series_init "${BLOCK_NAME:-m46}" "$S93/${DIST_NAME:-dist-q98}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-q98} = ${TRIAL_BRANCH:-trial/98q} $(cd "$REPO" && git rev-parse --short ${TRIAL_BRANCH:-trial/98q}) / q-all ${QALL:-0} / profile balanced / weather off / idle ${IDLE:-60} s / the machine must be at rest"
SIDE_PANES="character group comm map"
# Pane states: the lib's, and tmp (+ the Timers pane with the Pulse signal).
eval "$(declare -f state_filter | sed '1s/state_filter/lib_state_filter/')"
eval "$(declare -f state_panes | sed '1s/state_panes/lib_state_panes/')"
state_filter() { case $1 in tmp) echo "$(lib_state_filter all-on) | .panes.timers.on=true | .timers.signal=\"pulse\"";; *) lib_state_filter "$1";; esac; }
state_panes() { case $1 in tmp) echo "${TM_PANES:-character,timers,group,comm,map}";; *) lib_state_panes "$1";; esac; }
# q: the page's quiet clock (ADR 0197: data-wc-quiet-clock, absent on main), the pulse's and the fills' animations by state
# (stepped = paused), the timer rows, and the quiet page's counters (window.__wcQuiet, feat only: grid steps, extra passes,
# tests, at performance.now()), read at the start and the end, so the reduction gives steps a second (r10 F4).
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const an = document.getAnimations(); const st = (l) => l.reduce((o, a) => ((o[a.playState] = (o[a.playState] ?? 0) + 1), o), {}); const pulse = an.filter((a) => (a.animationName || '').startsWith('wc-tm-pulse')); const fills = an.filter((a) => a.transitionProperty === 'transform' && a.effect?.target?.classList?.contains('wc-gp-fill')); return { ...base, q: { quietClock: document.documentElement.dataset.wcQuietClock ?? null, anims: an.length, running: an.filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty || '?').slice(0, 12), pulse: st(pulse), fills: st(fills), pulsing: document.querySelectorAll('.is-pulse').length, tmRows: document.querySelectorAll('.wc-tm-chip, .wc-tm-rc').length, trialLS: localStorage.getItem('wc-trial'), quiet: window.__wcQuiet ? { at: performance.now(), steps: window.__wcQuiet.steps(), adopts: window.__wcQuiet.adopts(), tests: window.__wcQuiet.tests?.(), stepped: window.__wcQuiet.stepped() } : null } };"
N=${N:-80}
IDLE=${IDLE:-60}
B="WC_WEATHER=off~WC_GMCP=vitals~WC_IDLE=$IDLE"
# state -> pane state | extra KEY=VALUE (~-joined)
st() {
  case $1 in
    still) echo "all-on|${QALL:+WC_TRIAL=q-all}";;                                   # the still page: the clock not synced (no ring timer)
    pulse) echo "tmp|WC_STONES=1~WC_TRIAL=tm-warn:100000${QALL:+,q-all}";;   # M40 state 2: four spell timers, every one pulsing
    group) echo "all-on|WC_GROUP_HZ=${GROUP_HZ:-3}${QALL:+~WC_TRIAL=q-all}";;         # M40 state 3: a group-mate's vitals 3 times a second
    *) echo "unknown state $1" >&2; return 1;;
  esac
}
for r in ${ROUNDS:-1 2}; do
  entries=()
  for c in ${CLIENTS:-firefox0 firefox chromium}; do
    for s in ${STATES:-still pulse group}; do
      v=$(st "$s") || exit 1
      x=${v#*|}
      entries+=("$c|$s|${v%%|*}|$B${x:+~$x}")
    done
  done
  while IFS='|' read -r c s ps kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "${BLOCK_NAME:-M46} r$r $c $s" "$c" "$ps" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
series_run
