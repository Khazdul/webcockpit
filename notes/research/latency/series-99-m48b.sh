#!/bin/bash
# Stage 99 M48b (goal 1, ADR 0199): the final series' one block on one build. The start page left alone (the bench's
# WC_START=1: no Enter MUME, no connection, no sends): the warm-up, then WC_IDLE s whose package W (RAPL), client CPU and
# pictures/s are the state's cost; and (COCKPIT=1) one run that enters the cockpit after the start page (the sky
# disposed, its timer gone; the text's sends as usual).
# Builds: dist-m99s = bench/99s-main, dist-f99s = bench/99s-feat (main / feat/99-sky + BENCH95, BENCH96, BENCH98,
# BENCH99S: the start sky's paint counters on window.__wcSkyBench, in both). Pick with DIST_NAME and BENCH_BRANCH.
# No trial flags: the arm is the build. Run by run-m48b.sh (which checks the machine and switches the profile).
#
# STATES (the sky pinned by URL; game month 6 = summer):
#   day    13:00, fair (bodies ~10 Hz, clouds ~30 Hz)
#   night  23:00, clear (stars twinkle: bodies ~30 Hz)
# Runs a state in this block: FF0_N Firefox frame_rate 0, FF_N default Firefox, CR_N Chromium (shuffled together).
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M48B_PORT:-5504}
[ "$PORT" != 5173 ] || { echo "ABORT: never 5173" >&2; exit 1; }
series_init "${BLOCK_NAME:-m48b}" "$S93/${DIST_NAME:-dist-m99s}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-m99s} = ${BENCH_BRANCH:-bench/99s-main} $(cd "$REPO" && git rev-parse --short ${BENCH_BRANCH:-bench/99s-main}) / profile $(profile)${WANT_PROFILE:+ (wanted $WANT_PROFILE)} / start page / idle ${IDLE:-45} s / the machine must be at rest"
# The verify: where the page is, the sky's root (data-sky-clock: 'raf' | 'timer' on feat, absent on main), the paint
# counters (BENCH99S, with the time: the reduction takes rates between the two verifies), the page's quiet clock, the
# animations running.
VERIFY_PAGE='const sky = document.querySelector(".wc-start-sky"); const sb = window.__wcSkyBench ?? null; const an = document.getAnimations(); return { at: performance.now(), page: document.querySelector(".wc-start .wc-sm-item.is-sel") ? "start" : (document.querySelector(".wc-app") ? "cockpit" : "?"), cockpit: !!document.querySelector(".wc-cockpit"), sky: sky ? { ...sky.dataset } : null, sb: sb ? { ...sb } : null, query: location.search, quietClock: document.documentElement.dataset.wcQuietClock ?? null, anims: an.length, running: an.filter((a) => a.playState === "running").map((a) => a.animationName || a.transitionProperty || ((a.effect?.target?.tagName ?? "?") + "." + (a.effect?.target?.getAttribute?.("class") ?? ""))).slice(0, 8), iso: window.crossOriginIsolated };'
IDLE=${IDLE:-45}
sky_q() {
  case $1 in
    day) echo "skyHour=13&skyMonth=6&skyDay=10&skyWeather=fair";;
    night) echo "skyHour=23&skyMonth=6&skyDay=10&skyWeather=clear";;
    *) echo "unknown state $1" >&2; return 1;;
  esac
}
r=${ROUNDS:-1}
entries=()
for s in ${STATES:-day night}; do
  q=$(sky_q "$s") || exit 1
  for c in firefox0 firefox chromium; do
    case $c in firefox0) n=${FF0_N:-2};; firefox) n=${FF_N:-1};; chromium) n=${CR_N:-1};; esac
    for i in $(seq 1 "$n"); do entries+=("$c|$s|$i|WC_START=1~WC_IDLE=$IDLE~WC_QUERY=$q"); done
  done
done
while IFS='|' read -r c s i kv; do
  IFS='~' read -r -a kvs <<< "$kv"
  plan "${BLOCK_NAME:-m48b} r$r $c $s $i" "$c" - 0 "${kvs[@]}"
done < <(printf '%s\n' "${entries[@]}" | shuf)
# COCKPIT=1: Firefox frame_rate 0 enters the cockpit from the night sky's start page; 40 sends, 20 s idle (last).
if [ -n "$COCKPIT" ]; then
  plan "${BLOCK_NAME:-m48b} r$r firefox0 cockpit 1" firefox0 all-on "${COCKPIT_N:-40}" WC_WEATHER=off WC_GMCP=vitals WC_IDLE=20 "WC_QUERY=$(sky_q night)"
fi
series_run
