#!/bin/bash
# Stage 99 M51 (goal 3): the final series of stepping the pulse and the group fills at 20 Hz in every browser (ADR 0198,
# feat/99-step-all). One block per call (run-m51.sh); the block's runs come in RUNS, space-separated
# `client:state[:n]` (n runs of that pair, default 1), shuffled within the block. Each run: 80 unprompted sends
# (Char.Vitals; the text by time, reduce-m51.mjs), then WC_IDLE s at rest (package W, client CPU), as M43/M46.
# States:
#   still  the still page (all panes, the clock not synced);
#   pulse  four spell timers, every one pulsing (M40 state 2);
#   group  a group-mate's vitals 3 times a second (WC_GROUP_HZ, M40 state 3);
#   heavy  the pulse state with heavy text: each reply 40 more lines of a fight in colour (WC_REPLY_LINES=40, about
#          3.2 KB, a screenful a reply). No idle phase (at rest it is the pulse state).
# Builds (DIST_NAME): dist-m99 = bench/99-main (ADR 0197: stepped only in 'asap'), dist-f99 = bench/99-feat (stepped
# in every browser). PROFILE=performance: the block runs in `performance` (the lib's plan_profile: switched after the
# start, 20 s to settle, the saved profile put back at the block's end; every run INVALID if the profile differs).
# Weather off, own port 5507.
#
# The verify also hooks Animation.prototype.currentTime's setter at the start (after the warm-up) and returns, at the
# end, the times of every batch of writes (writes less than 2 ms apart are one batch): the quiet page's steps and
# extra passes, so the reducer reads the steps' gaps in the sends and at rest (does heavy text make the pulse hitch?).
# Main makes no writes in a vsync browser (nothing stepped); the setter is the browser's own behind one call.
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M51_PORT:-5507}
[ "$PORT" != 5173 ] || exit 1
series_init "${BLOCK_NAME:-m51}" "$S93/${DIST_NAME:-dist-f99}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-f99} = $(cat "$S93/${DIST_NAME:-dist-f99}.commit" 2>/dev/null) / profile ${PROFILE:-balanced} / weather off / idle ${IDLE:-60} s / the machine must be at rest"
SIDE_PANES="character group comm map"
# Pane states: the lib's, and tmp (+ the Timers pane with the Pulse signal), as series-98-m43.sh.
eval "$(declare -f state_filter | sed '1s/state_filter/lib_state_filter/')"
eval "$(declare -f state_panes | sed '1s/state_panes/lib_state_panes/')"
state_filter() { case $1 in tmp) echo "$(lib_state_filter all-on) | .panes.timers.on=true | .timers.signal=\"pulse\"";; *) lib_state_filter "$1";; esac; }
state_panes() { case $1 in tmp) echo "${TM_PANES:-character,timers,group,comm,map}";; *) lib_state_panes "$1";; esac; }
# q as series-98-m43.sh (the quiet clock, the pulse's and fills' animations by state, the quiet page's counters), and
# stepT: the step-write hook (installed by the first verify; the second returns n, t0 = the first batch's time in ms
# since the epoch, d = the gaps between batches in tenths of a ms, comma-joined).
STEP_HOOK="(() => { const T = window.__wcStepT; if (T) return { n: T.length, t0: T[0] ?? null, d: T.slice(1).map((x, i) => Math.round((x - T[i]) * 10)).join(',') }; const W = (window.__wcStepT = []); const D = Object.getOwnPropertyDescriptor(Animation.prototype, 'currentTime'); if (!D || !D.set) return { hooked: false }; Object.defineProperty(Animation.prototype, 'currentTime', { configurable: true, enumerable: D.enumerable, get: D.get, set(v) { const t = performance.timeOrigin + performance.now(); if (!(t - W[W.length - 1] < 2) && W.length < 20000) W.push(t); D.set.call(this, v); } }); return { hooked: true }; })()"
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const an = document.getAnimations(); const st = (l) => l.reduce((o, a) => ((o[a.playState] = (o[a.playState] ?? 0) + 1), o), {}); const pulse = an.filter((a) => (a.animationName || '').startsWith('wc-tm-pulse')); const fills = an.filter((a) => a.transitionProperty === 'transform' && a.effect?.target?.classList?.contains('wc-gp-fill')); return { ...base, q: { quietClock: document.documentElement.dataset.wcQuietClock ?? null, anims: an.length, running: an.filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty || '?').slice(0, 12), pulse: st(pulse), fills: st(fills), pulsing: document.querySelectorAll('.is-pulse').length, tmRows: document.querySelectorAll('.wc-tm-chip, .wc-tm-rc').length, trialLS: localStorage.getItem('wc-trial'), quiet: window.__wcQuiet ? { at: performance.now(), steps: window.__wcQuiet.steps(), adopts: window.__wcQuiet.adopts(), tests: window.__wcQuiet.tests?.(), stepped: window.__wcQuiet.stepped() } : null, stepT: ${STEP_HOOK} } };"
N=${N:-80}
IDLE=${IDLE:-60}
B="WC_WEATHER=off~WC_GMCP=vitals"
# state -> pane state | extra KEY=VALUE (~-joined)
st() {
  case $1 in
    still) echo "all-on|WC_IDLE=$IDLE";;
    pulse) echo "tmp|WC_IDLE=$IDLE~WC_STONES=1~WC_TRIAL=tm-warn:100000";;
    group) echo "all-on|WC_IDLE=$IDLE~WC_GROUP_HZ=${GROUP_HZ:-3}";;
    heavy) echo "tmp|WC_IDLE=0~WC_STONES=1~WC_TRIAL=tm-warn:100000~WC_REPLY_LINES=${REPLY_LINES:-40}";;
    *) echo "unknown state $1" >&2; return 1;;
  esac
}
[ "${PROFILE:-balanced}" = balanced ] || plan_profile "$PROFILE"
entries=()
for spec in $RUNS; do
  IFS=: read -r c s n <<< "$spec"
  v=$(st "$s") || exit 1
  for i in $(seq "${n:-1}"); do entries+=("$c|$s|$i|${v%%|*}|$B~${v#*|}"); done
done
# The label's round is the run's number within its pair (r1, r2, r3): every run its own dump.
while IFS='|' read -r c s i ps kv; do
  IFS='~' read -r -a kvs <<< "$kv"
  plan "$BLOCK_NAME r$i $c $s" "$c" "$ps" "$N" "${kvs[@]}"
done < <(printf '%s\n' "${entries[@]}" | shuf)
series_run
