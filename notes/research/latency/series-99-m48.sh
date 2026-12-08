#!/bin/bash
# Stage 99 M48 (goal 1): the start page under Firefox's layout.frame_rate 0. What draws the watts there, against default
# Firefox on the same page (Chromium a control row). Each run: the page loads and stays on the start page (the bench's
# WC_START=1: no Enter MUME, no connection, no sends), the warm-up, then WC_IDLE s: the idle phase's package W (RAPL),
# client CPU and pictures/s are the state's cost.
# One build (dist-t99 = trial/99: main + TRIAL99 flags, src/bench99.ts) serves every arm; the arm is a trial flag
# (localStorage 'wc-trial') or a start sky URL parameter (src/start/sky/params.ts, in production builds too).
# The default settings (weather on: it does not reach the start page, whose sky is its own engine, ADR 0124).
#
# STATES (the sky, pinned by URL so every run sees the same one; game month 6 = summer, no snow):
#   day    13:00, fair (a few clouds: the bodies at ~10 Hz, the clouds at ~30 Hz)
#   night  23:00, clear (stars twinkle: the bodies at ~30 Hz, shooting stars)
#   snow   13:00 in winter (month 0), snow (the front canvas on every frame on the high tier: precipMs 0)
#   cloudy 13:00, clouds
#   now    no pins: the sky as the start page clock and its weather director give it at the run
# ARMS (firefox0; FF_ARMS default Firefox; CR_ARMS Chromium):
#   base             nothing changed (a flag 'base' that nothing reads, so every arm loads the page twice alike)
#   sky-off          the engine never mounted: the CSS sky only                       (what the engine costs in all)
#   sky-freeze       ?skyFreeze: the engine paints one frame and stops                (its loop and paints)
#   sky-reduce       ?skyMotion=reduce: a still sky repainted every 2 s                (the reduced-motion path)
#   sky-no-paint     the loop runs on animation frames, paints only its first frame   (the loop alone)
#   sky-no-bodies / sky-no-clouds / sky-no-precip   that canvas held after its first frame
#   sheen-off        the wordmark's sheen never runs (5 s every 20-45 s)
#   alm-still        the almanac's 1 s clock stands
#   sky-tick:MS      the loop on a drift-corrected MS timer, always
#   fix              sky-tick-asap:16.667: the loop on a 60 Hz timer once the page says 'asap' (the candidate fix)
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M48_PORT:-5501}
[ "$PORT" != 5173 ] || { echo "ABORT: never 5173" >&2; exit 1; }
series_init "${BLOCK_NAME:-m48}" "$S93/${DIST_NAME:-dist-t99}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-t99} = ${TRIAL_BRANCH:-trial/99} $(cd "$REPO" && git rev-parse --short ${TRIAL_BRANCH:-trial/99}) / profile $(profile)${WANT_PROFILE:+ (wanted $WANT_PROFILE)} / start page / idle ${IDLE:-60} s / the machine must be at rest"
# The start page's verify: where the page is, the sky engine's layers and counters (TRIAL99), the page's frame-rate answer,
# the animations running, the wordmark's sheen. Read after the warm-up and at the end: the reduction takes rates from both.
VERIFY_PAGE='const sky = document.querySelector(".wc-start-sky"); const t = window.__wcTrial99 ?? null; const an = document.getAnimations(); return { at: performance.now(), page: document.querySelector(".wc-start .wc-sm-item.is-sel") ? "start" : (document.querySelector(".wc-app") ? "cockpit" : "?"), cockpit: !!document.querySelector(".wc-cockpit"), sky: sky ? { ...sky.dataset } : null, skyCanvases: sky ? [...sky.querySelectorAll("canvas")].map((c) => `${c.width}x${c.height}${c.style.display === "none" ? "-" : ""}`).join(",") : null, trial: t ? { ...t } : null, trialLS: localStorage.getItem("wc-trial"), query: location.search, quietClock: document.documentElement.dataset.wcQuietClock ?? null, asapGaps: (document.documentElement.dataset.wcAsapGaps ?? "").slice(0, 120) || null, quiet: window.__wcQuiet ? { mode: window.__wcQuiet.mode?.(), tests: window.__wcQuiet.tests?.() } : null, anims: an.length, running: an.filter((a) => a.playState === "running").map((a) => a.animationName || a.transitionProperty || ((a.effect?.target?.tagName ?? "?") + "." + (a.effect?.target?.getAttribute?.("class") ?? ""))).slice(0, 8), iso: window.crossOriginIsolated };'
N=0
IDLE=${IDLE:-60}
B="WC_START=1~WC_IDLE=$IDLE"
# state -> the sky's URL parameters
sky_q() {
  case $1 in
    day) echo "skyHour=13&skyMonth=6&skyDay=10&skyWeather=fair";;
    night) echo "skyHour=23&skyMonth=6&skyDay=10&skyWeather=clear";;
    snow) echo "skyHour=13&skyMonth=0&skyDay=10&skyWeather=snow";;
    cloudy) echo "skyHour=13&skyMonth=6&skyDay=10&skyWeather=clouds";;
    now) echo "";;
    *) echo "unknown state $1" >&2; return 1;;
  esac
}
# arm -> trial flag | extra URL parameter
arm() {
  case $1 in
    base) echo "base|";;
    sky-freeze) echo "base|skyFreeze";;
    sky-reduce) echo "base|skyMotion=reduce";;
    fix) echo "sky-tick-asap:16.667|";;
    sky-off|sky-no-paint|sky-no-bodies|sky-no-clouds|sky-no-precip|sheen-off|alm-still|sky-tick:*|sky-tick-asap:*) echo "$1|";;
    *) echo "unknown arm $1" >&2; return 1;;
  esac
}
ARMS=${ARMS:-base sky-off sky-freeze sky-no-paint sky-no-bodies sky-no-clouds sheen-off sky-tick:16.667 fix}
FF_ARMS=${FF_ARMS:-base fix}
CR_ARMS=${CR_ARMS:-base}
for r in ${ROUNDS:-1 2}; do
  entries=()
  for c in ${CLIENTS:-firefox0 firefox chromium}; do
    case $c in firefox0) arms=$ARMS;; firefox) arms=$FF_ARMS;; chromium) arms=$CR_ARMS;; *) echo "unknown client $c" >&2; exit 1;; esac
    for s in ${STATES:-day night}; do
      q=$(sky_q "$s") || exit 1
      for a in $arms; do
        v=$(arm "$a") || exit 1
        fl=${v%%|*} xq=${v#*|}
        q2=$q; [ -z "$xq" ] || q2="${q:+$q&}$xq"
        entries+=("$c|$s|$a|$B~WC_TRIAL=$fl${q2:+~WC_QUERY=$q2}")
      done
    done
  done
  while IFS='|' read -r c s a kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "${BLOCK_NAME:-M48} r$r $c $s $a" "$c" - "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
series_run
