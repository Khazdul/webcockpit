#!/bin/bash
# Stage 100 M56b (the final series of the resting vignette, review r24 F4): the body module's resting vignette at
# FPS_STILL (3 Hz) in Gecko with its real time step (ADR 0201), main against the fix, against the text. Two builds,
# one a block (run-m56b.sh), the arm is the build:
#   main   s100/dist-mv100, bench/100-vmain (main + BENCH95/BENCH100 counters + the M55/M56 bench tools): the
#          vignette at FPS_SLOW 12 Hz everywhere
#   feat   s100/dist-fv100, bench/100-vfeat (feat/100-rest-vignette + the same commits): resting alone and settled,
#          in Gecko (Env.cpu), at FPS_STILL 3 Hz with its real step; sleeping, standing and Chromium as main
# Neither build has the trial code (no window.__wcTrial100). The verify reads the bench-only worker counters of
# BENCH95/BENCH100 (src/weather/worker/bench95.ts, switched on by wx-seed:1 in localStorage 'wc-trial', which also
# seeds the worker's Math.random the same on both builds): window.__wcTrial.wx = { frames, x95: { byRate (the loop's
# frames by its rate), pageFrames, path ('page'|'ph'), mods: { <id>: { n, clk, page, busy, fps, win: { k, s, hz,
# clk, page, busy } } }, at } }. Per module: its runs, its clock (the sum of its steps, s), runs on the page path and
# runs that drew, the rate it last asked for, and over the last 10 s of wall time its runs per second (hz), its clock
# per wall second (clk: 1.0 = the real step; 0.75 = 1/3 s frames clamped to DT_MAX 0.25 s) and its page and busy
# shares. The verify after the warm-up and at the end (after the idle phase) both carry it; the end window is the
# resting state the watts are measured in.
# Clients: chromium (text by S3), firefox (default Firefox, rule W), firefox0 (layout.frame_rate 0, rule W).
# ARM=main|feat and DIST_NAME=dist-mv100|dist-fv100 per block; RUNS is space-separated `client:state[:n]` (n runs,
# default 1), shuffled within the block; labels `state.arm` (rest.main, stand.feat, ...). Each run: N (80) unprompted
# sends every 0.3-0.6 s (WC_GMCP=vitals: Char.Vitals in each reply), then IDLE (60) s at rest (package W, client CPU).
# The panes are the lib's all-on (character, group, comm, map). States, as M56 (series-100-m56.sh):
#   stand  weather on, indoors (Char.Vitals weather null), day (the game clock seeded at 12:00), position standing
#   rest   as stand, position resting: the body vignette (12 Hz on main; 3 Hz on feat in Gecko once settled)
#   sleep  as stand, position sleeping (the vignette deeper; 12 Hz on both builds)
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M56B_PORT:-5515}
[ "$PORT" != 5173 ] || exit 1
ARM=${ARM:?ARM=main or feat}
case $ARM in main) want=dist-mv100;; feat) want=dist-fv100;; *) echo "unknown arm $ARM" >&2; exit 1;; esac
DIST_NAME=${DIST_NAME:-$want}
[ "$DIST_NAME" = "$want" ] || [ -n "$SMOKE" ] || { echo "arm $ARM wants $want, not $DIST_NAME" >&2; exit 1; }
series_init "${BLOCK_NAME:-m56b}" "$S93/$DIST_NAME" v13
SERIES_NOTE="${NOTE:+$NOTE / }arm $ARM: $DIST_NAME = $(cat "$S93/$DIST_NAME.commit" 2>/dev/null) / profile balanced / weather on, indoors, day / idle ${IDLE:-60} s / the machine must be at rest"
# The lib's verify carries trial.wx (the counters above) whole; t100 must stay null (no trial build).
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); return { ...base, t100: window.__wcTrial100 ? 'PRESENT' : null, trialLS: localStorage.getItem('wc-trial'), at: Math.round(performance.now()) };"
N=${N:-80}
IDLE=${IDLE:-60}
B="WC_GMCP=vitals~WC_IDLE=$IDLE~WC_WEATHER=indoors~WC_CLOCK=day~WC_TRIAL=wx-seed:1"
st() {
  case $1 in
    stand) echo "all-on|$B~WC_POSITION=standing";;
    rest) echo "all-on|$B~WC_POSITION=resting";;
    sleep) echo "all-on|$B~WC_POSITION=sleeping";;
    *) echo "unknown state $1" >&2; return 1;;
  esac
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
