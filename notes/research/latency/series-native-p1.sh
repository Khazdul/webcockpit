#!/bin/bash
# native/ P1a and P1b, official: powwow in kitty, the native app's raw core (--raw) and the app with its shared
# TypeScript core, panes and map (a clean --dir), all through MMapper, same ruler and server bytes as M70
# (series-103-m70.sh): server socket write -> first Wayland commit after it, headed, mains, performance.
#   scene u  text on its own;  c  the reply 45 +- 15 ms after a typed `l` + Enter (wtype through the compositor)
# ROUNDS (3) rounds, the six cells shuffled within each, N (40) sends a run. The bench types, so it runs on an
# empty workspace of its own (P1_WS, 19), never beside the owner's windows.
#   WALK=1 ...   as in play: every reply is a step in Bree with Event.Moved, Room.Info and Char.Vitals, the group's
#                vitals come twice a second between, so the map moves and the panes are fed (without raw, which has none).
#   SMOKE=1 ...  one round, 8 sends, no guard.   DRY=1 ...  the plan.
# Reduce: node notes/research/latency/native-p1-numbers.mjs <dir>
cd "$(dirname "$0")/../../.." || exit 1
S93=${P1_DIR:-$HOME/.cache/webcockpit-latency/native-p1${WALK:+-walk}}${SMOKE:+-smoke}
WARM=${WARM:-10}
[ -z "$SMOKE" ] || { WARM=5 N=6 ROUNDS=1; }
. notes/research/latency/series-93-lib.sh
BENCH_WS=${P1_WS:-19} NO_PAGES=1
series_init p1 "$S93/no-pages"
SERIES_NOTE="native P1${WALK:+, a walk} / tools $(git rev-parse --short=8 HEAD) / workspace $BENCH_WS / the machine must be at rest"
eval "$(declare -f cfg | sed '1s/cfg/lib_cfg/')"
cfg() { case $1 in raw|core) M=native P='{}';; powwow) M=kitty P='{}';; *) lib_cfg "$1";; esac; }
eval "$(declare -f run | sed '1s/run/lib_run/')"
APP=$WC_TMP/commit-bench-app
run() {
  local g log n=$4; log=$DUMPS/$(echo "$1" | tr ' /' '__').out
  if [ -z "$SMOKE" ]; then
    g=$(notes/research/latency/guard-m61.sh $$ 2>&1) || { echo "# STOP: $g" >> "$OUT"; exit 1; }
    echo "$g" | sed 's/^/# guard /' >> "$OUT"
  fi
  rm -rf "$APP"; mkdir -p "$APP"
  lib_run "$@"
  grep -qE "^[a-z]+ sends $n " "$log" || echo "# INVALID: fewer than $n sends" >> "$OUT"
}
[ "$(hyprctl clients -j | jq "[.[] | select(.workspace.id == $BENCH_WS)] | length")" = 0 ] || { echo "ABORT: workspace $BENCH_WS is not empty" >&2; exit 1; }
plan_profile performance
[ -n "$CELLS" ] || { CELLS="powwow.u powwow.c core.u core.c"; [ -n "$WALK" ] || CELLS="$CELLS raw.u raw.c"; }
for r in $(seq "${ROUNDS:-3}"); do
  for id in $(printf '%s\n' $CELLS | shuf); do
    c=${id%.*} kv=(WC_MMAPPER=1)
    case $c in powwow) kv+=(WC_CLIENT=powwow);; raw) kv+=("WC_NATIVE_ARGS=--raw");; core) kv+=("WC_NATIVE_ARGS=--dir $APP --enter --marks");; esac
    [ -z "$WALK" ] || kv+=(WC_MMAPPER_ROOMS=1 WC_GMCP=vitals WC_GMCP_TCP=1 WC_GROUP_HZ=2)
    [ "${id#*.}" = u ] || kv+=(WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 WC_KEYS=wtype)
    plan "p1 r$r $id" "$c" - "${N:-40}" "${kv[@]}"
  done
done
series_run
