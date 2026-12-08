#!/bin/bash
# Stage 99 M50 (goal 3, "first explain"): traces and profiles of why moving things hold the text, and a confirming
# bench comparison for default Firefox's `gfx.vsync.compositor.unobserve-count`. One block per call (run-m50.sh):
#   PART=traces: 20 unprompted sends a run, no idle phase; Chromium with a Chrome trace (WC_TRACE, the categories of
#     notes/research/latency/hold-cause-99.md), default Firefox with the Gecko profiler (WC_PROFILE). RUNS picks them,
#     space-separated client:state[:tag] (tag `db`: Chromium with --double-buffer-compositing; client firefoxu1: default
#     Firefox with gfx.vsync.compositor.unobserve-count = 1).
#   PART=bench: 80 sends and IDLE s at rest (W, CPU), RUNS as above, each `client:state:round` (no traces).
# Builds (DIST_NAME): dist-m99 = bench/99-main (the quiet page steps only in 'asap': the pulse runs on the compositor in
# Chromium and default Firefox), dist-f99 = bench/99-feat (stepping at 20 Hz in every browser). Weather off, balanced
# (checked by run-m50.sh, never changed), own port 5506.
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M50_PORT:-5506}
[ "$PORT" != 5173 ] || exit 1
series_init "${BLOCK_NAME:-m50}" "$S93/${DIST_NAME:-dist-f99}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-f99} = $(cat "$S93/${DIST_NAME:-dist-f99}.commit" 2>/dev/null) / part ${PART:-traces} / profile balanced / weather off"
SIDE_PANES="character group comm map"
# Firefox with the compositor's vsync unobserved after one idle vsync (default 10; a startup pref, StaticPrefList `mirror: once`).
eval "$(declare -f cfg | sed '1s/cfg/lib_cfg/')"
# firefoxu0: 0 (added after the first blocks: with 1 the compositor still observed every vsync between 20 Hz steps).
cfg() { case $1 in firefoxu1) M=firefox; P='{"gfx.vsync.compositor.unobserve-count":1}';; firefoxu0) M=firefox; P='{"gfx.vsync.compositor.unobserve-count":0}';; *) lib_cfg "$1";; esac; }
# Pane states: the lib's, and tmp (+ the Timers pane with the Pulse signal), as series-98-m43.sh.
eval "$(declare -f state_filter | sed '1s/state_filter/lib_state_filter/')"
eval "$(declare -f state_panes | sed '1s/state_panes/lib_state_panes/')"
state_filter() { case $1 in tmp) echo "$(lib_state_filter all-on) | .panes.timers.on=true | .timers.signal=\"pulse\"";; *) lib_state_filter "$1";; esac; }
state_panes() { case $1 in tmp) echo "${TM_PANES:-character,timers,group,comm,map}";; *) lib_state_panes "$1";; esac; }
# The page's quiet clock and the pulse's animations (running or paused = stepped), as series-98-m43.sh.
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const an = document.getAnimations(); const st = (l) => l.reduce((o, a) => ((o[a.playState] = (o[a.playState] ?? 0) + 1), o), {}); const pulse = an.filter((a) => (a.animationName || '').startsWith('wc-tm-pulse')); const fills = an.filter((a) => a.transitionProperty === 'transform' && a.effect?.target?.classList?.contains('wc-gp-fill')); return { ...base, q: { quietClock: document.documentElement.dataset.wcQuietClock ?? null, anims: an.length, running: an.filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty || '?').slice(0, 12), pulse: st(pulse), fills: st(fills), pulsing: document.querySelectorAll('.is-pulse').length, tmRows: document.querySelectorAll('.wc-tm-chip, .wc-tm-rc').length, trialLS: localStorage.getItem('wc-trial'), quiet: window.__wcQuiet ? { at: performance.now(), steps: window.__wcQuiet.steps(), adopts: window.__wcQuiet.adopts(), tests: window.__wcQuiet.tests?.(), stepped: window.__wcQuiet.stepped() } : null } };"
CATS=cc,viz,gpu,benchmark,blink.user_timing,wayland,devtools.timeline,graphics.pipeline,disabled-by-default-cc.debug.scheduler,disabled-by-default-cc.debug.scheduler.frames,disabled-by-default-devtools.timeline.frame,disabled-by-default-viz.gpu_composite_time,disabled-by-default-display.framedisplayed
FILTERS=GeckoMain,Compositor,Renderer,WRRenderBackend,WRSceneBuilder,Vsync,SwComposite
B=(WC_WEATHER=off WC_GMCP=vitals)
# state -> pane state and its extra settings
pane() { case $1 in still) echo all-on;; pulse) echo tmp;; *) echo "unknown state $1" >&2; return 1;; esac; }
extra() { case $1 in pulse) echo "WC_STONES=1 WC_TRIAL=tm-warn:100000";; *) echo;; esac; }
for spec in $RUNS; do
  IFS=: read -r c s x <<< "$spec"
  ps=$(pane "$s") || exit 1
  # shellcheck disable=SC2207
  ex=($(extra "$s"))
  if [ "${PART:-traces}" = traces ]; then
    name="${BLOCK_NAME} r1 $c $s${x:+-$x}"
    f="$S93/$BLOCK_NAME/$(echo "$name" | tr ' /' '__')"
    case $c in
      chromium) kv=("WC_TRACE=$f.trace.json" "WC_TRACE_CATS=$CATS"); [ "$x" = db ] && kv+=("WC_CHROMIUM_ARGS=--double-buffer-compositing");;
      firefox*) kv=("WC_PROFILE=$f.profile.json" "WC_PROFILE_FILTERS=$FILTERS" "WC_PROFILE_FEATURES=${PROF_FEATURES:-cpu,markersallthreads}" "WC_PROFILE_INTERVAL=1");;
    esac
    plan "$name" "$c" "$ps" "${N:-20}" "${B[@]}" WC_IDLE=0 "${ex[@]}" "${kv[@]}"
  else
    plan "${BLOCK_NAME} r${x:-1} $c $s" "$c" "$ps" "${N:-80}" "${B[@]}" "WC_IDLE=${IDLE:-30}" "${ex[@]}"
  fi
done
series_run
