#!/bin/bash
# Stage 99 goal 2 (M49): glass-98.sh with a clip. After the measured recording the same recorder process records
# CLIP_SECS more (default 4; 0: none) with the same fixed box and writes those frames (glass-cap `rec ... <frames>`)
# to <run>.frames; glass-clip.mjs makes the owner's clips from them after the block (run-m49.sh). The verify also
# reads window.__wcT99 (the trial build's loop counts, its lock, the last steps' times). Dumps in s99, port 5503.
#
# (glass-98.sh's header:) Stage 98 goal 3: the balloons' flight on the glass, with the fixed-box recorder (README.md). One call is one
# block. It is the same bench as stage 97's glass-97.sh (series-93-lib.sh, commit-bench.mjs: the real, headed
# system Firefox on a production build, balloons up), and the run's CSS puts a magenta marker on `.wc-balloon`
# and a cyan one on `.rig-envb`. Differences from glass-97.sh:
# - ONE recorder process for the whole block (`glass-cap serve`), launched with one fixed box (GLASS_BOX, logical
#   px; GLASS_GRID=N for the grid of bands). Each run asks it to record with the same box, and a different box
#   stops the block.
# - Hyprland's health (hypr-idle.sh, 10 s, the empty bench workspace shown) before and after the block. The block
#   does not start, and the caller should stop, above HYPR_LIMIT (3 %) or HYPR_CLIMB (1.5) points above HYPR_BASE
#   (the series' first reading, when given).
# - Its own port (GLASS_PORT, default 5498; never 5173), dumps in ~/.cache/webcockpit-latency/s98.
#
#   BLOCK_NAME=m44-x DIST_NAME=dist-t98 PROFS=balanced CLIENTS=firefox0 \
#     CANDS="bal:10,bal-seed:1,bal-clock:frames bal:10,bal-seed:1,bal-clock:timer" ROUNDS=1 NOSHUF=1 glass-98.sh
#
# Per run: N sends (default 80, the `u` scene; the cost line `cost sends` is the watts, with no recorder running),
# then WC_IDLE s (IDLE, default 55) with nothing sent. The recorder runs CAP_SECS (default 45) from CAP_DELAY s
# (default 5) after the idle phase starts. CAP=none: no recorder at all (no process, no session; the asap counts).
# Dumps: $S93/<block>/<run>.glass.txt (the recorder), .phase, .json/.out (the bench's).
# Exit: 0 done; 10 Hyprland too busy before the block (nothing run); 11 too busy after it; 12 the recorder failed.
HERE=$(cd "$(dirname "$0")" && pwd)
export S93=${S93:-$HOME/.cache/webcockpit-latency/s99}
. "$HERE/../../../latency/series-93-lib.sh"
PORT=${GLASS_PORT:-5503}
[ "$PORT" != 5173 ] || { echo "ABORT: port 5173 is the owner's" >&2; exit 1; }
series_init "${BLOCK_NAME:?}" "$S93/${DIST_NAME:-dist-b99}" v13
# the trial build's own state, read with the lib's verify (TRIAL99B)
VERIFY_PAGE="${VERIFY_PAGE%\}}, b99: (() => { const t = window.__wcT99; if (!t) return null; return { flags: t.flags, period: t.period, steps: t.steps, byTimer: t.byTimer, byTick: t.byTick, byWatchdog: t.byWatchdog, lock: t.lock, times: t.times(3000) }; })() }"
CLIP_SECS=${CLIP_SECS:-4}
GLASS=${GLASS:-$S93/glass-cap}
GLASS_BOX=${GLASS_BOX:-940,90,400,990}
CAP=${CAP:-idle}
N=${N:-80}
HYPR_LIMIT=${HYPR_LIMIT:-3} HYPR_CLIMB=${HYPR_CLIMB:-1.5}
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-b99} / profiles ${PROFS:-balanced} / candidates ${CANDS} / glass recorder $CAP ${CAP_SECS:-45} s box $GLASS_BOX${GLASS_GRID:+ grid $GLASS_GRID}"
MARK='.wc-balloon::after{content:"";position:absolute;left:0;top:0;width:10px;height:10px;background:#f0f}.rig-envb::after{content:"";position:absolute;left:0;top:0;width:10px;height:10px;background:#0ff}'
[ "$CAP" = none ] || [ -x "$GLASS" ] || { echo "ABORT: no $GLASS (glass/build.sh)" >&2; exit 1; }

# hypr_check <when>: one reading, into $OUT and stdout. False when too busy (the limit, or a climb from HYPR_BASE).
hypr_check() {
  local line pct
  line=$(HYPR_IDLE_WS=$BENCH_WS "$HERE/hypr-idle.sh" 10 "$HYPR_LIMIT")
  local rc=$?
  echo "# $1: $line" | tee -a "$OUT"
  pct=$(echo "$line" | awk '{print $3}')
  [ $rc -eq 0 ] || return 1
  if [ -n "$HYPR_BASE" ] && awk -v p="$pct" -v b="$HYPR_BASE" -v c="$HYPR_CLIMB" 'BEGIN{exit !(p > b + c)}'; then
    echo "# $1: Hyprland CLIMBED: $pct % against $HYPR_BASE % at the series' start" | tee -a "$OUT"; return 1
  fi
}

# The lib's run, wrapped: when the bench's phase mark comes, the block's recorder is told to record; the run waits
# for it (its PID alive, its `.done` file).
eval "$(declare -f run | sed '1s/^run /lib_run /')"
run() {
  local label=$1 name; name=$(echo "$label" | tr ' /' '__')
  if [ "$CAP" = none ]; then lib_run "$@"; return; fi
  local pf=$DUMPS/$name.phase gf=$DUMPS/$name.glass.txt
  rm -f "$pf" "$gf" "$gf.done" "$gf.sent" "${gf%.glass.txt}".clip.glass.txt* "${gf%.glass.txt}".frames*
  export WC_PHASE_FILE=$pf
  local want=$CAP delay=${CAP_DELAY:-5}
  (
    for _ in $(seq 3000); do grep -q "^$want " "$pf" 2>/dev/null && break; grep -q '^end ' "$pf" 2>/dev/null && exit 0; sleep 0.1; done
    grep -q "^$want " "$pf" 2>/dev/null || exit 0
    sleep "$delay"
    : > "$gf.sent"
    echo "rec ${CAP_SECS:-45} $gf $GLASS_BOX" > "$GLASS_CTL"
    # the recording ends by itself; wait while the recorder lives, at most its time + 60 s
    for _ in $(seq $(( (${CAP_SECS:-45} + 60) * 5 ))); do [ -e "$gf.done" ] && break; kill -0 "$GLASS_PID" 2>/dev/null || exit 1; sleep 0.2; done
    [ -e "$gf.done" ] || exit 1
    [ "$CLIP_SECS" != 0 ] || exit 0
    # the clip: the same process, the same box, its frames kept (the run's idle phase must last CAP_DELAY + CAP_SECS + CLIP_SECS + 2 s)
    local cf=${gf%.glass.txt}.clip.glass.txt
    echo "rec $CLIP_SECS $cf $GLASS_BOX ${gf%.glass.txt}.frames" > "$GLASS_CTL"
    for _ in $(seq $(( (CLIP_SECS + 60) * 5 ))); do [ -e "$cf.done" ] && exit 0; kill -0 "$GLASS_PID" 2>/dev/null || exit 1; sleep 0.2; done
    exit 1
  ) &
  local cap=$!
  lib_run "$@"
  # a run that died before its idle phase never sends the command: its waiter goes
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

restore_balanced() { powerprofilesctl set balanced 2>/dev/null; }

for r in ${ROUNDS:-1}; do
  for p in ${PROFS:-balanced}; do
    plan_profile "$p"
    entries=()
    for c in ${CLIENTS:-firefox0}; do
      for cand in ${CANDS:?}; do entries+=("$c|$cand"); done
    done
    while IFS='|' read -r c cand; do
      plan "${BLOCK_NAME} r$r $p $c $cand" "$c" all-on "$N" "WC_CLOCK=day" "WC_WEATHER=on" "WC_GMCP=vitals" "WC_IDLE=${IDLE:-55}" "WC_TRIAL=wx-sky:quiet,$cand" "WC_CSS=$MARK"
    done < <(printf "%s\n" "${entries[@]}" | grep -vE -- "${EXCLUDE:-^$}" | { if [ -n "$NOSHUF" ]; then cat; else shuf; fi; })
  done
done
if [ -n "$DRY" ]; then series_run; exit 0; fi
# the bench's own MUD port must be free (another agent's bench holding it fails every run)
[ -z "$(ss -ltnH 'sport = :4701')" ] || { echo "ABORT: port 4701 (the bench's server) is taken" >&2; exit 1; }

mkdir -p "$DUMPS"
: > "$OUT.pre"
OUT_FINAL=$OUT; OUT=$OUT.pre   # series_run starts $OUT afresh: the readings before it go in front afterwards
hypr_check "hyprland before $BLOCK_NAME" || { cat "$OUT" >> "$S93/hypr-stops.log"; echo "STOP: Hyprland too busy before $BLOCK_NAME" >&2; exit 10; }
OUT=$OUT_FINAL

if [ "$CAP" != none ]; then
  GLASS_CTL=$S93/tmp/glass-$BLOCK_NAME.ctl
  mkdir -p "$S93/tmp"; rm -f "$GLASS_CTL"; mkfifo "$GLASS_CTL"
  "$GLASS" serve --box "$GLASS_BOX" ${GLASS_GRID:+--grid "$GLASS_GRID"} --ctl "$GLASS_CTL" --hypr-pid "$(pidof Hyprland)" --parent $$ 2> "$S93/$BLOCK_NAME.glass.log" &
  GLASS_PID=$!
  sleep 0.5
  kill -0 "$GLASS_PID" 2>/dev/null || { echo "ABORT: the recorder did not start ($S93/$BLOCK_NAME.glass.log)" >&2; restore_balanced; exit 12; }
fi
# series_run's own EXIT trap (cleanup) replaces any of ours; the recorder goes with this shell (--parent) anyway
( series_run ); src=$?
if [ -n "$GLASS_PID" ]; then
  echo quit > "$GLASS_CTL"
  # a recording still waiting for a frame ends within a second or two; anything longer is stopped
  for _ in $(seq 100); do kill -0 "$GLASS_PID" 2>/dev/null || break; sleep 0.2; done
  kill "$GLASS_PID" 2>/dev/null
  wait "$GLASS_PID"
  rm -f "$GLASS_CTL"
fi
restore_balanced
{ cat "$OUT.pre"; cat "$OUT"; } > "$OUT.tmp" && mv "$OUT.tmp" "$OUT"; rm -f "$OUT.pre"
[ -z "$GLASS_PID" ] || echo "# recorder: $(grep -E 'end, distinct boxes' "$S93/$BLOCK_NAME.glass.log" | sed 's/^glass-cap //')" >> "$OUT"
[ $src -eq 0 ] || { echo "the block ended with $src" >&2; exit 12; }
hypr_check "hyprland after $BLOCK_NAME" || { echo "STOP: Hyprland too busy after $BLOCK_NAME" >&2; exit 11; }
exit 0
