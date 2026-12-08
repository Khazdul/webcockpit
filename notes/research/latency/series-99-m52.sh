#!/bin/bash
# Stage 99 M52 (goal 3, below 20 ms): a settings tip for default Firefox, `gfx.vsync.compositor.unobserve-count` = 0
# (M50 fix 2, M53 proposal A). One build, dist-f99 (bench/99-feat: stepping in every browser, what main will be); the
# arm is the Firefox pref, set in the profile's user.js (WC_PREFS; a startup pref, read once):
#   firefox      default Firefox (the pref at its default, 10)      firefoxu0   the same with the pref 0
#   firefox0     layout.frame_rate 0 (instant paint)                 firefox0u0  the same with the pref 0 (sanity check)
# One block per call (run-m52.sh); RUNS is space-separated `client:state[:n]`, shuffled within the block. Each run:
# 80 unprompted sends (Char.Vitals; the text by time, reduce-m52.mjs), then WC_IDLE s at rest (package W, client CPU).
# States (all weather off but night, cloudy, bal):
#   still   the still page (all panes)
#   pulse   four spell timers, every one pulsing (M40 state 2; stepped at 20 Hz on f99)
#   group   a group-mate's vitals 3 times a second (WC_GROUP_HZ; the fills stepped at 20 Hz on f99)
#   night   the sky at night, the page path (M41: WC_CLOCK=night, weather on, wx-sky:quiet)
#   cloudy  the server's sky clouds ('~'), the clock seeded to day, wx-sky:quiet (M41)
#   bal     balloons: a made-up balloon 1 s after the start and then every 10 s (bal:10, M47), clock day, wx-sky:quiet
# The step-write hook of series-99-m51.sh stays in the verify (both arms alike). Each run's user.js lines for the two
# prefs are copied to <dump>.prefs while the browser starts (the proof that the arm's pref was written).
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M52_PORT:-5509}
[ "$PORT" != 5173 ] || exit 1
series_init "${BLOCK_NAME:-m52}" "$S93/${DIST_NAME:-dist-f99}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-f99} = $(cat "$S93/${DIST_NAME:-dist-f99}.commit" 2>/dev/null) / arm ${ARM:-?} / profile balanced / idle ${IDLE:-60} s / the machine must be at rest"
SIDE_PANES="character group comm map"
eval "$(declare -f cfg | sed '1s/cfg/lib_cfg/')"
cfg() {
  case $1 in
    firefoxu0) M=firefox; P='{"gfx.vsync.compositor.unobserve-count":0}';;
    firefox0u0) M=firefox; P='{"layout.frame_rate":0,"gfx.vsync.compositor.unobserve-count":0}';;
    *) lib_cfg "$1";;
  esac
}
# The run, with a watcher that copies the pref lines of the bench's user.js (it lives in $WC_TMP/commit-bench-*/profile
# until the run's cleanup) next to the dump. Waits at most 40 s, polling 4 times a second; the browser starts meanwhile.
eval "$(declare -f run | sed '1s/run/lib_run/')"
run() {
  local name w=; name=$(echo "$1" | tr ' /' '__')
  case $2 in firefox*)
    ( for _ in $(seq 160); do
        f=$(ls "$WC_TMP"/commit-bench-*/profile/user.js 2>/dev/null | head -1)
        if [ -n "$f" ]; then { echo "user.js $f"; grep -E 'unobserve|frame_rate' "$f" || echo "(neither pref)"; } > "$DUMPS/$name.prefs"; exit 0; fi
        sleep 0.25
      done; echo "user.js not seen" > "$DUMPS/$name.prefs" ) &
    w=$!;;
  esac
  lib_run "$@"
  [ -z "$w" ] || wait "$w"
}
eval "$(declare -f state_filter | sed '1s/state_filter/lib_state_filter/')"
eval "$(declare -f state_panes | sed '1s/state_panes/lib_state_panes/')"
state_filter() { case $1 in tmp) echo "$(lib_state_filter all-on) | .panes.timers.on=true | .timers.signal=\"pulse\"";; *) lib_state_filter "$1";; esac; }
state_panes() { case $1 in tmp) echo "${TM_PANES:-character,timers,group,comm,map}";; *) lib_state_panes "$1";; esac; }
STEP_HOOK="(() => { const T = window.__wcStepT; if (T) return { n: T.length, t0: T[0] ?? null, d: T.slice(1).map((x, i) => Math.round((x - T[i]) * 10)).join(',') }; const W = (window.__wcStepT = []); const D = Object.getOwnPropertyDescriptor(Animation.prototype, 'currentTime'); if (!D || !D.set) return { hooked: false }; Object.defineProperty(Animation.prototype, 'currentTime', { configurable: true, enumerable: D.enumerable, get: D.get, set(v) { const t = performance.timeOrigin + performance.now(); if (!(t - W[W.length - 1] < 2) && W.length < 20000) W.push(t); D.set.call(this, v); } }); return { hooked: true }; })()"
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const an = document.getAnimations(); const st = (l) => l.reduce((o, a) => ((o[a.playState] = (o[a.playState] ?? 0) + 1), o), {}); const pulse = an.filter((a) => (a.animationName || '').startsWith('wc-tm-pulse')); const fills = an.filter((a) => a.transitionProperty === 'transform' && a.effect?.target?.classList?.contains('wc-gp-fill')); return { ...base, q: { quietClock: document.documentElement.dataset.wcQuietClock ?? null, anims: an.length, running: an.filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty || '?').slice(0, 12), pulse: st(pulse), fills: st(fills), pulsing: document.querySelectorAll('.is-pulse').length, tmRows: document.querySelectorAll('.wc-tm-chip, .wc-tm-rc').length, trialLS: localStorage.getItem('wc-trial'), quiet: window.__wcQuiet ? { at: performance.now(), steps: window.__wcQuiet.steps(), adopts: window.__wcQuiet.adopts(), tests: window.__wcQuiet.tests?.(), stepped: window.__wcQuiet.stepped() } : null, stepT: ${STEP_HOOK} } };"
N=${N:-80}
IDLE=${IDLE:-60}
st() {
  case $1 in
    still) echo "all-on|WC_WEATHER=off~WC_GMCP=vitals~WC_IDLE=$IDLE";;
    pulse) echo "tmp|WC_WEATHER=off~WC_GMCP=vitals~WC_IDLE=$IDLE~WC_STONES=1~WC_TRIAL=tm-warn:100000";;
    group) echo "all-on|WC_WEATHER=off~WC_GMCP=vitals~WC_IDLE=$IDLE~WC_GROUP_HZ=${GROUP_HZ:-3}";;
    night) echo "all-on|WC_CLOCK=night~WC_WEATHER=on~WC_GMCP=vitals~WC_IDLE=$IDLE~WC_TRIAL=wx-sky:quiet";;
    cloudy) echo "all-on|WC_CLOCK=day~WC_WEATHER=clouds~WC_GMCP=vitals~WC_IDLE=$IDLE~WC_TRIAL=wx-sky:quiet";;
    bal) echo "all-on|WC_CLOCK=day~WC_WEATHER=on~WC_GMCP=vitals~WC_IDLE=$IDLE~WC_TRIAL=wx-sky:quiet,bal:10";;
    *) echo "unknown state $1" >&2; return 1;;
  esac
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
