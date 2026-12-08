#!/bin/bash
# Stage 101 M60 (goal 2, ADR 0202): the series of the resting and sleeping vignette removed (series-101-m60.sh). Two
# builds, the arm is the build: A main (s101/dist-mv101, bench/101-vmain) and B feat (s101/dist-fv101,
# bench/101-vfeat). ABBA by build: four blocks main feat feat main, one build a block, the runs shuffled within it.
# Each block:
#   firefox (default) rest x2, sleep x1, stand x1; chromium rest x1, sleep x1, stand x1
# so over the series, per side: default Firefox rest 4, sleep 2, stand 2; Chromium rest 2, sleep 2, stand 2 (each
# build's stand is the level feat's rest and sleep should reach). 80 sends + 60 s at rest each. `balanced` (checked,
# never changed; put back by the trap if anything changed it), own port 5520, no recorder. Hyprland's idle CPU on
# ws 9 before every block (STOP over 3 %) and after; STOP on battery; `LockedHint` noted with every block. Starts
# only when GO-M60 exists and MEASURING does not; MEASURING exists from the first block to the end (the trap
# removes it).
# Run it from the bench/101-vmain worktree (the tools are the same on both bench branches; the build is the dist).
#   DRY=1: the plan and the time, nothing run.
# Reduce: node notes/research/latency/reduce-m60.mjs m60-main-r1 m60-feat-r1 m60-feat-r2 m60-main-r2
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s101
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m60.log
BLOCKS=(main-r1 feat-r1 feat-r2 main-r2)
RUNS_B=${RUNS_B:-"firefox:rest:2 firefox:sleep:1 firefox:stand:1 chromium:rest:1 chromium:sleep:1 chromium:stand:1"}
dist_of() { case $1 in main) echo dist-mv101;; feat) echo dist-fv101;; esac; }
if [ -n "$DRY" ]; then
  t=0
  for b in "${BLOCKS[@]}"; do
    out=$(env DRY=1 S93=$S BLOCK_NAME=m60-$b ARM=${b%-r*} RUNS="$RUNS_B" notes/research/latency/series-101-m60.sh) || exit 1
    echo "$out"
    t=$((t + $(echo "$out" | grep -m1 'runs, about' | sed -E 's/.*about ([0-9]+) min.*/\1/') + 1))
  done
  echo "M60: ${#BLOCKS[@]} blocks, about $t min with the idle checks (Hyprland 12 s before and after each block)"
  exit 0
fi
for a in main feat; do
  d=$(dist_of $a)
  [ -f "$S/$d/index.html" ] && [ -s "$S/$d.commit" ] || { echo "ABORT: no $S/$d or its .commit" >&2; exit 1; }
done
grep -q '^bench/101-vmain ' "$S/dist-mv101.commit" && grep -q '^bench/101-vfeat ' "$S/dist-fv101.commit" || { echo "ABORT: the .commit files do not name bench/101-vmain and bench/101-vfeat" >&2; exit 1; }
[ -e "$S/GO-M60" ] || { echo "ABORT: no $S/GO-M60" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "ABORT: on battery" >&2; exit 1;; esac
echo "M60 $(date -Is) pid $$" > "$S/MEASURING"
trap 'rm -f "$S/MEASURING"; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
block() { # block <name> <arm>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get) before $1" | tee -a "$LOG"; exit 1; }
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1  $(state)  $h" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=$1 ARM=$2 DIST_NAME="$(dist_of "$2")" RUNS="$RUNS_B" NOTE="M60 arm $2" notes/research/latency/series-101-m60.sh > "$S/$1.log" 2>&1 || { echo "ABORT: $1 failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
}
echo "# $(date -Is) M60 start  $(state)  A $(cat "$S/dist-mv101.commit")  B $(cat "$S/dist-fv101.commit")" | tee -a "$LOG"
for b in "${BLOCKS[@]}"; do block "m60-$b" "${b%-r*}"; done
echo "# $(date -Is) M60 end  $(state)" | tee -a "$LOG"
node notes/research/latency/reduce-m60.mjs $(printf 'm60-%s ' "${BLOCKS[@]}") > "$S/m60-reduced.txt" 2>&1
