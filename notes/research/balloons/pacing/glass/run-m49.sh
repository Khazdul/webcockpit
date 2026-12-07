#!/bin/bash
# M49 (stage 99 goal 2): the balloon options under Firefox `layout.frame_rate` 0, for the owner to choose from.
# Firefox frame_rate 0 on `balanced` (checked, never changed), one production build of bench/99b (dist-b99:
# trial/99b's flags + BENCH95/96 only), seeded flights (`bal:10,bal-seed:1`), the clock forced by `bal-clock`:
#   F  bal-clock:frames               the compositor flight (reference: even, about 55 W)
#   T  bal-clock:timer                ADR 0196's 60 Hz timer (reference: about 25 W, 4-14 % uneven)
#   L  bal-clock:timer,bal-lock       the steps clocked by a worker's animation frames (Firefox's own vsync source)
#   H  bal-clock:timer,bal-30         30 Hz steps (each picture held two refreshes; read by the hold measure, H = 2)
#   X  bal-clock:timer,bal-2x         120 Hz steps (every refresh a new picture whatever the phase; a tool)
#   R  bal-clock:timer,bal-rigstill   60 Hz, the rig still at a natural pose, only the flight moves
#   C  bal-clock:timer,bal-capfr      the compositor flight with a steps() easing at 60 Hz (does Firefox paint less?)
# EXTRA="arm ..." adds arms (for example bal-clock:timer,bal-30,bal-lock once L is known to lock).
# ABBA: block r1 in the order above, block r2 reversed: two runs an arm. Per run: 80 sends (the cost line
# `cost sends`: watts and the text, with no recorder), then 58 s idle: the recorder 45 s of it from 5 s in (the glass
# figures), then 4 s more from the same recorder process and box with its frames kept (the clip). ONE recorder process
# per block, ONE fixed box (glass-99.sh, GLASS_BOX default 940,90,400,990). Hyprland's idle CPU before and after
# every block (hypr-idle.sh, workspace 9): the series stops above 3 % or 1.5 points over its first reading.
# After each block (the machine no longer measured): the clips (glass-clip.mjs: <run>.mp4 real time, -quarter.mp4,
# -strip.png; the raw frames removed once encoded), and a side-by-side of the block's quarter-speed clips.
#
#   notes/research/balloons/pacing/glass/run-m49.sh          (DRY=1: the plan, nothing run; BLOCK=m49)
# Before the first run: the dated prediction in ~/.cache/webcockpit-latency/s99/notes-m49.txt (the runner stops
# without it). Expected time: 14 runs of about 2 min 20 s, 4 Hyprland checks, the clips: about 36 min.
# Afterwards:
#   node notes/research/balloons/pacing/glass/reduce-m49.mjs                     (W, text, bad, hold, lag, the loop)
#   node notes/research/balloons/pacing/glass/uneven-99.mjs --offset=<realtime-mono ms> ~/.cache/webcockpit-latency/s99/m49-r1/*.glass.txt
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
G=$HERE/glass-99.sh
S=$HOME/.cache/webcockpit-latency/s99
B=${BLOCK:-m49}
LOG=$S/$B.log
export GLASS_PORT=${GLASS_PORT:-5503}
[ "$GLASS_PORT" != 5173 ] || { echo "ABORT: port 5173 is the owner's" >&2; exit 1; }
mkdir -p "$S"
say() { echo "$*" | tee -a "$LOG"; }
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status 2>/dev/null | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) governor=$(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor) epp=$(cat /sys/devices/system/cpu/cpu0/cpufreq/energy_performance_preference) load=$(cut -d' ' -f1 /proc/loadavg)"; }

[ -f "$S/dist-b99/index.html" ] || { echo "ABORT: no $S/dist-b99 (npx vite build --outDir $S/dist-b99 on bench/99b)" >&2; exit 1; }
export GLASS=$S/glass-cap
[ -x "$GLASS" ] || { echo "ABORT: no $GLASS (OUT=$S glass/build.sh)" >&2; exit 1; }
COMMON="NOSHUF=1 DIST_NAME=dist-b99 PROFS=balanced CLIENTS=firefox0 N=80 IDLE=58 CAP_SECS=45 CAP_DELAY=5 CLIP_SECS=4"
SEED=bal:10,bal-seed:1
ARMS_A="$SEED,bal-clock:frames $SEED,bal-clock:timer $SEED,bal-clock:timer,bal-lock $SEED,bal-clock:timer,bal-30 $SEED,bal-clock:timer,bal-2x $SEED,bal-clock:timer,bal-rigstill $SEED,bal-clock:timer,bal-capfr"
for e in ${EXTRA:-}; do ARMS_A="$ARMS_A $SEED,$e"; done
ARMS_B=$(echo $ARMS_A | tr ' ' '\n' | tac | paste -sd' ')

if [ -n "${DRY:-}" ]; then
  env $COMMON DRY=1 BLOCK_NAME=$B-r1 CANDS="$ARMS_A" ROUNDS=1 "$G"
  env $COMMON DRY=1 BLOCK_NAME=$B-r2 CANDS="$ARMS_B" ROUNDS=2 "$G"
  exit 0
fi

# preconditions: the prediction written, mains, unlocked, balanced (not changed here), nothing else measuring
[ -s "$S/notes-$B.txt" ] || { echo "ABORT: write the dated prediction $S/notes-$B.txt first" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: the profile is $(powerprofilesctl get), not balanced" >&2; exit 1; }
case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "ABORT: on battery" >&2; exit 1;; esac
[ "$(locked)" = no ] || { echo "ABORT: the screen is locked" >&2; exit 1; }
if pgrep -f "^(timeout [0-9]+ )?node .*commit-bench\.mjs" >/dev/null; then echo "ABORT: another bench is running (commit-bench.mjs)" >&2; exit 1; fi
command -v ffmpeg >/dev/null || echo "# note: no ffmpeg: the clips are not made (the frames stay)" | tee -a "$LOG"

say "# $B start $(date)  $(state)  trial/99b $(cd "$HERE" && git rev-parse --short HEAD)  offset realtime-mono $(python3 -c 'import time; print((time.clock_gettime_ns(0) - time.clock_gettime_ns(1)) / 1e6)') ms"
first=$(HYPR_IDLE_WS=9 "$HERE/hypr-idle.sh" 10 3); rc=$?
say "# $B first reading: $first"
[ $rc -eq 0 ] || { say "STOP: Hyprland too busy at the start (cure: README.md)"; exit 10; }
export HYPR_BASE; HYPR_BASE=$(echo "$first" | awk '{print $3}')

clips() { # <block>: the clips from the block's frames, then a side-by-side of its quarter-speed clips
  local dir=$S/$1 f list=() labels=()
  command -v ffmpeg >/dev/null || return 0
  for f in "$dir"/*.frames; do
    [ -e "$f" ] || continue
    if node "$HERE/glass-clip.mjs" "$f" >> "$LOG" 2>&1; then rm -f "$f"; else say "# clip failed: $f (frames kept)"; fi
  done
  for f in "$dir"/*-quarter.mp4; do [ -e "$f" ] && list+=("$f"); done
  [ ${#list[@]} -ge 2 ] || return 0
  local args=() fl="" i=0 n
  for f in "${list[@]}"; do
    n=$(basename "$f" -quarter.mp4 | sed -E 's/.*bal-seed:1,//; s/bal-clock://' | tr ':,' ' +')
    args+=(-i "$f"); fl="$fl[$i:v]drawtext=fontfile=/usr/share/fonts/TTF/DejaVuSansMono.ttf:text='$n':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.6[v$i];"; i=$((i + 1))
  done
  for j in $(seq 0 $((i - 1))); do fl="$fl[v$j]"; done
  ffmpeg -hide_banner -loglevel error -y "${args[@]}" -filter_complex "${fl}hstack=inputs=$i:shortest=1[o]" -map '[o]' -c:v libx264 -crf 16 -pix_fmt yuv420p "$S/$1-side-by-side-quarter.mp4" >> "$LOG" 2>&1 \
    && say "# side by side: $S/$1-side-by-side-quarter.mp4"
}

block() { # <name> <env ...>
  local name=$1; shift
  say "# $(date +%T) block $name  $(state)"
  env "$@" BLOCK_NAME="$name" "$G" > "$S/$name.out.log" 2>&1
  local rc=$?
  say "# $(date +%T) block $name ended $rc: $(grep -h '^# hyprland\|^# recorder' "$S/$name.txt" 2>/dev/null | paste -sd' ' -)"
  if [ $rc -ne 0 ]; then say "STOP after $name (exit $rc; 10/11 Hyprland, 12 the recorder; README.md). $(state)"; exit $rc; fi
  clips "$name"
}

block "$B-r1" $COMMON CANDS="$ARMS_A" ROUNDS=1
block "$B-r2" $COMMON CANDS="$ARMS_B" ROUNDS=2
node "$HERE/reduce-m49.mjs" "$B-r1" "$B-r2" | tee -a "$LOG"
say "# $B end $(date)  $(state)"
