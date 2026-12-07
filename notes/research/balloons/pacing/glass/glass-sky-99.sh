#!/bin/bash
# Stage 99 M48b (goal 1, ADR 0199): the start sky on the glass. Does the sky's 60 Hz timer under Firefox frame_rate 0
# show more uneven pictures than frames do? ONE recorder process for the whole block (`glass-cap serve --sky`, one
# fixed box over the sky, GLASS_BOX, logical px): each frame of the box is compared with the last and the changed
# pixels written (glass-cap.c, --sky). Analysis: sky-glass-99.mjs.
# The bench (series-93-lib.sh, commit-bench.mjs WC_START=1: the start page left alone, no connection, no sends) on two
# builds, one sub-block each in the order SUBS (default "m f f m", ABBA): dist-m99s (bench/99s-main), dist-f99s
# (bench/99s-feat). Each sub-block's runs (shuffled): Firefox frame_rate 0 night and day; on feat also default Firefox
# night and day (the frames' reference: the same code as main there).
# Per run: the warm-up, then IDLE s (default 40); the recorder runs CAP_SECS (default 30) from CAP_DELAY s (default 5)
# after the idle phase starts. Hyprland's health (hypr-idle.sh, 10 s, the empty bench workspace shown) before and after
# the block: it does not start, and the caller should stop, above HYPR_LIMIT (3 %) or HYPR_CLIMB (1.5) points above
# HYPR_BASE (the series' first reading, when given). The profile is not changed (the caller's).
# Its own port (GLASS_PORT, default 5504; never 5173), dumps in ~/.cache/webcockpit-latency/s99/<block>-<sub>.
#
#   BLOCK_NAME=m48b-glass notes/research/balloons/pacing/glass/glass-sky-99.sh        (DRY=1: the plan only)
#
# Exit: 0 done; 10 Hyprland too busy before the block (nothing run); 11 too busy after it; 12 the recorder failed.
HERE=$(cd "$(dirname "$0")" && pwd)
export S93=${S93:-$HOME/.cache/webcockpit-latency/s99}
. "$HERE/../../../latency/series-93-lib.sh"
PORT=${GLASS_PORT:-5504}
[ "$PORT" != 5173 ] || { echo "ABORT: port 5173 is the owner's" >&2; exit 1; }
BLOCK_NAME=${BLOCK_NAME:-m48b-glass}
GLASS=${GLASS:-$S93/glass-sky/glass-cap}
# the sky's left side below any browser toolbar: stars at night, the clouds band by day; clear of the wordmark,
# the menu, the quote and the almanac. No screenshot to check it (every screencopy box is a session Hyprland keeps):
# sky-glass-99.mjs tells from the changes a second whether the box saw the sky move.
GLASS_BOX=${GLASS_BOX:-40,160,560,280}
IDLE=${IDLE:-40}
HYPR_LIMIT=${HYPR_LIMIT:-3} HYPR_CLIMB=${HYPR_CLIMB:-1.5}
[ -n "$DRY" ] || [ -x "$GLASS" ] || { echo "ABORT: no $GLASS (OUT=$S93/glass-sky glass/build.sh)" >&2; exit 1; }
VERIFY_SKY='const sky = document.querySelector(".wc-start-sky"); const sb = window.__wcSkyBench ?? null; return { at: performance.now(), page: document.querySelector(".wc-start .wc-sm-item.is-sel") ? "start" : "?", sky: sky ? { ...sky.dataset } : null, sb: sb ? { ...sb } : null, query: location.search };'
sky_q() {
  case $1 in
    day) echo "skyHour=13&skyMonth=6&skyDay=10&skyWeather=fair";;
    night) echo "skyHour=23&skyMonth=6&skyDay=10&skyWeather=clear";;
  esac
}

hypr_check() {
  local line pct
  line=$(HYPR_IDLE_WS=$BENCH_WS "$HERE/hypr-idle.sh" 10 "$HYPR_LIMIT")
  local rc=$?
  echo "# $1: $line" | tee -a "$S93/$BLOCK_NAME.txt"
  pct=$(echo "$line" | awk '{print $3}')
  [ $rc -eq 0 ] || return 1
  if [ -n "$HYPR_BASE" ] && awk -v p="$pct" -v b="$HYPR_BASE" -v c="$HYPR_CLIMB" 'BEGIN{exit !(p > b + c)}'; then
    echo "# $1: Hyprland CLIMBED: $pct % against $HYPR_BASE % at the series' start" | tee -a "$S93/$BLOCK_NAME.txt"; return 1
  fi
}

# The lib's run, wrapped (as glass-98.sh): when the idle phase starts the recorder is told to record; the run waits for
# it (its PID alive, its `.done` file).
eval "$(declare -f run | sed '1s/^run /lib_run /')"
run() {
  local label=$1 name; name=$(echo "$label" | tr ' /' '__')
  local pf=$DUMPS/$name.phase gf=$DUMPS/$name.glass.txt
  rm -f "$pf" "$gf" "$gf.done" "$gf.sent"
  export WC_PHASE_FILE=$pf
  (
    for _ in $(seq 3000); do grep -q "^idle " "$pf" 2>/dev/null && break; grep -q '^end ' "$pf" 2>/dev/null && exit 0; sleep 0.1; done
    grep -q "^idle " "$pf" 2>/dev/null || exit 0
    sleep "${CAP_DELAY:-5}"
    : > "$gf.sent"
    echo "rec ${CAP_SECS:-30} $gf $GLASS_BOX" > "$GLASS_CTL"
    for _ in $(seq $(( (${CAP_SECS:-30} + 60) * 5 ))); do [ -e "$gf.done" ] && exit 0; kill -0 "$GLASS_PID" 2>/dev/null || exit 1; sleep 0.2; done
    exit 1
  ) &
  local cap=$!
  lib_run "$@"
  if [ ! -e "$gf.sent" ]; then kill "$cap" 2>/dev/null; wait "$cap" 2>/dev/null; local crc=0; else wait "$cap"; local crc=$?; fi
  rm -f "$gf.sent"
  unset WC_PHASE_FILE
  if [ -s "$gf" ]; then
    echo "# glass: $(grep -c '^[0-9]' "$gf") lines; $(grep -E '^# (cycles|hyprland|distinct)' "$gf" | sed 's/^# //' | paste -sd ';' -) ($gf)" >> "$OUT"
  else echo "# glass: NO RECORDING" >> "$OUT"; fi
  if ! kill -0 "$GLASS_PID" 2>/dev/null || [ $crc -ne 0 ]; then
    echo "# glass: the recorder is gone or did not finish: the block stops" >> "$OUT"
    exit 12
  fi
}

# one sub-block: its plan on one build
sub_plan() {
  local b=$1 sub=$2 entries=() c s
  PLAN=()
  series_init "$sub" "$S93/dist-${b}99s" v13
  SERIES_NOTE="M48b glass / build $b (dist-${b}99s = bench/99s-$([ "$b" = m ] && echo main || echo feat)) / start page / idle $IDLE s / sky glass ${CAP_SECS:-30} s box $GLASS_BOX / profile $(profile)"
  VERIFY_PAGE=$VERIFY_SKY
  for s in night day; do
    entries+=("firefox0|$s")
    [ "$b" = m ] || entries+=("firefox|$s")
  done
  while IFS='|' read -r c s; do
    plan "$sub r1 $c $s 1" "$c" - 0 WC_START=1 "WC_IDLE=$IDLE" "WC_QUERY=$(sky_q "$s")"
  done < <(printf '%s\n' "${entries[@]}" | shuf)
}

SUBS=${SUBS:-m f f m}
if [ -n "$DRY" ]; then
  k=0; for b in $SUBS; do k=$((k + 1)); sub_plan "$b" "$BLOCK_NAME-$k$b"; ( series_run ); done
  exit 0
fi
[ -z "$(ss -ltnH 'sport = :4701')" ] || { echo "ABORT: port 4701 (the bench's server) is taken" >&2; exit 1; }
mkdir -p "$S93/tmp"
: > "$S93/$BLOCK_NAME.txt"
hypr_check "hyprland before $BLOCK_NAME" || { echo "STOP: Hyprland too busy before $BLOCK_NAME" >&2; exit 10; }
GLASS_CTL=$S93/tmp/glass-$BLOCK_NAME.ctl
rm -f "$GLASS_CTL"; mkfifo "$GLASS_CTL"
"$GLASS" serve --sky --box "$GLASS_BOX" --ctl "$GLASS_CTL" --hypr-pid "$(pidof Hyprland)" --parent $$ 2> "$S93/$BLOCK_NAME.glass.log" &
GLASS_PID=$!
sleep 0.5
kill -0 "$GLASS_PID" 2>/dev/null || { echo "ABORT: the recorder did not start ($S93/$BLOCK_NAME.glass.log)" >&2; exit 12; }
src=0 k=0
for b in $SUBS; do
  k=$((k + 1))
  sub_plan "$b" "$BLOCK_NAME-$k$b"
  echo "# sub-block $BLOCK_NAME-$k$b (build $b) $(date +%T)" >> "$S93/$BLOCK_NAME.txt"
  # series_run's EXIT trap (cleanup: the preview, the desk) runs as the subshell ends
  ( series_run ); src=$?
  [ $src -eq 0 ] || break
done
echo quit > "$GLASS_CTL"
for _ in $(seq 100); do kill -0 "$GLASS_PID" 2>/dev/null || break; sleep 0.2; done
kill "$GLASS_PID" 2>/dev/null
wait "$GLASS_PID"
rm -f "$GLASS_CTL"
echo "# recorder: $(grep -E 'end, distinct boxes' "$S93/$BLOCK_NAME.glass.log" | sed 's/^glass-cap //')" >> "$S93/$BLOCK_NAME.txt"
[ $src -eq 0 ] || { echo "a sub-block ended with $src" >&2; exit 12; }
hypr_check "hyprland after $BLOCK_NAME" || { echo "STOP: Hyprland too busy after $BLOCK_NAME" >&2; exit 11; }
exit 0
