#!/bin/bash
# M44 (stage 98 goal 3): the balloons' timer made even? Stage 97's three trials, never measured, on the fixed-box
# recorder. Firefox `frame_rate` 0 on `balanced` (the profile is checked, never changed), one production build of
# trial/98 (dist-t98), seeded flights (`bal:10,bal-seed:1`), the clock forced by `bal-clock` (no test):
#   F  bal-clock:frames                  the compositor flight (as before ADR 0196)
#   T  bal-clock:timer                   ADR 0196's 60 Hz timer
#   P  bal-clock:timer,bal-parts         (a) the flight left on the compositor, only the rig's parts stepped
#   S  bal-clock:timer,bal-step:16.6664  (b) the timer at the measured paint rate: the screen's refresh fitted on
#        M38's glass (m38b-t-r1 compositor flight, 35 s: 16.6664 ms, 60.0009 Hz). That is STEP_MS to 0.002 %: if
#        the period were the cause, S would read like F; expected to read like T (a replicate of T)
#   N  bal-clock:timer,bal-snap          (c) each step moves the clocks by whole periods
# ABBA: block r1 F T P S N, block r2 N S P T F (two runs an arm). Per run: 80 sends (the cost line `cost sends`,
# with no recorder), then 55 s idle, the recorder 45 s of it. One recorder process per block, one fixed box
# (glass-98.sh). Hyprland's idle CPU before and after every block: the series stops above 3 %, or 1.5 points over
# its first reading.
# Then the 'asap' test's reliability (no recorder, so no screencopy at all): ASAP_N launches each of firefox0 with
# ADR 0196's test as built, firefox0 with asap-v2, and default Firefox with asap-v2 (must stay 'frames'), shuffled
# by round. Counted by asap-count.mjs ('timer' / 'frames' at the end of each run, and how it was decided).
#
#   notes/research/balloons/pacing/glass/run-m44.sh            (DRY=1: the plan and the time, nothing run)
#   PARTS="main asap" (default both), ASAP_N=8, BLOCK=m44
# Expected time: main about 26 min (2 blocks of 5 runs, about 2 min 15 s a run), asap about 28 min (24 runs of
# about 65 s, 2 checks): about 55 min in all.
# Every block's header and run lines note BAT*/status, LockedHint, the profile, the governor and Hyprland's CPU.
# Afterwards:
#   node glass-table.mjs ~/.cache/webcockpit-latency/s98/m44-r{1,2}.txt
#   node glass-check.mjs ~/.cache/webcockpit-latency/s98/m44-r{1,2}/*.glass.txt
#   node asap-count.mjs ~/.cache/webcockpit-latency/s98/m44-asap.txt --rows
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
G=$HERE/glass-98.sh
S=$HOME/.cache/webcockpit-latency/s98
B=${BLOCK:-m44}
PARTS=${PARTS:-main asap}
ASAP_N=${ASAP_N:-8}
LOG=$S/$B.log
mkdir -p "$S"
say() { echo "$*" | tee -a "$LOG"; }
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status 2>/dev/null | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) governor=$(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor) epp=$(cat /sys/devices/system/cpu/cpu0/cpufreq/energy_performance_preference) load=$(cut -d' ' -f1 /proc/loadavg)"; }

[ -f "$S/dist-t98/index.html" ] || { echo "ABORT: no $S/dist-t98 (npx vite build --outDir $S/dist-t98 on trial/98)" >&2; exit 1; }
[ -x "$S/glass-cap" ] || { echo "ABORT: no $S/glass-cap (build.sh)" >&2; exit 1; }
COMMON="NOSHUF=1 DIST_NAME=dist-t98 PROFS=balanced CLIENTS=firefox0"
SEED=bal:10,bal-seed:1
ARMS_A="$SEED,bal-clock:frames $SEED,bal-clock:timer $SEED,bal-clock:timer,bal-parts $SEED,bal-clock:timer,bal-step:16.6664 $SEED,bal-clock:timer,bal-snap"
ARMS_B=$(echo $ARMS_A | tr ' ' '\n' | tac | paste -sd' ')

if [ -n "${DRY:-}" ]; then
  for p in $PARTS; do case $p in
    main) env $COMMON DRY=1 BLOCK_NAME=$B-r1 CANDS="$ARMS_A" ROUNDS=1 N=80 IDLE=55 CAP_SECS=45 "$G"
          env $COMMON DRY=1 BLOCK_NAME=$B-r2 CANDS="$ARMS_B" ROUNDS=2 N=80 IDLE=55 CAP_SECS=45 "$G";;
    asap) env DRY=1 DIST_NAME=dist-t98 PROFS=balanced BLOCK_NAME=$B-asap CAP=none CLIENTS="firefox0 firefox" CANDS="$SEED $SEED,asap-v2" EXCLUDE='^firefox\|bal:10,bal-seed:1$' ROUNDS="$(seq -s' ' "$ASAP_N")" N=10 IDLE=15 "$G";;
  esac; done
  exit 0
fi

# preconditions: mains, unlocked, balanced (this series does not change the profile), nothing else measuring
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: the profile is $(powerprofilesctl get), not balanced (set it by hand first)" >&2; exit 1; }
case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "ABORT: on battery" >&2; exit 1;; esac
[ "$(locked)" = no ] || { echo "ABORT: the screen is locked" >&2; exit 1; }
if pgrep -f "^(timeout [0-9]+ )?node .*commit-bench\.mjs" >/dev/null; then echo "ABORT: another bench is running (commit-bench.mjs)" >&2; exit 1; fi

say "# $B start $(date)  $(state)  trial/98 $(cd "$HERE" && git rev-parse --short HEAD)"
first=$(HYPR_IDLE_WS=9 "$HERE/hypr-idle.sh" 10 3); rc=$?
say "# $B first reading: $first"
[ $rc -eq 0 ] || { say "STOP: Hyprland too busy at the start (cure: README.md)"; exit 10; }
export HYPR_BASE; HYPR_BASE=$(echo "$first" | awk '{print $3}')

block() { # <name> <env ...>
  local name=$1; shift
  say "# $(date +%T) block $name  $(state)"
  env "$@" BLOCK_NAME="$name" "$G" > "$S/$name.out.log" 2>&1
  local rc=$?
  say "# $(date +%T) block $name ended $rc: $(grep -h '^# hyprland\|^# recorder' "$S/$name.txt" 2>/dev/null | paste -sd' ' -)"
  if [ $rc -ne 0 ]; then say "STOP after $name (exit $rc; 10/11 Hyprland, 12 the recorder; README.md). $(state)"; exit $rc; fi
}

for p in $PARTS; do case $p in
  main)
    block "$B-r1" $COMMON CANDS="$ARMS_A" ROUNDS=1 N=80 IDLE=55 CAP_SECS=45 CAP_DELAY=5 ${GLASS_GRID:+GLASS_GRID=$GLASS_GRID}
    block "$B-r2" $COMMON CANDS="$ARMS_B" ROUNDS=2 N=80 IDLE=55 CAP_SECS=45 CAP_DELAY=5 ${GLASS_GRID:+GLASS_GRID=$GLASS_GRID};;
  asap)
    # firefox0 with the test as built and with asap-v2; default Firefox with asap-v2 only (EXCLUDE: default Firefox
    # without the flag, known 'frames'); shuffled within each round
    block "$B-asap" DIST_NAME=dist-t98 PROFS=balanced CAP=none CLIENTS="firefox0 firefox" CANDS="$SEED $SEED,asap-v2" \
      EXCLUDE='^firefox\|bal:10,bal-seed:1$' ROUNDS="$(seq -s' ' "$ASAP_N")" N=10 IDLE=15
    node "$HERE/asap-count.mjs" "$S/$B-asap.txt" | tee -a "$LOG";;
esac; done
say "# $B end $(date)  $(state)"
