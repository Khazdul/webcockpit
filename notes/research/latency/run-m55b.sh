#!/bin/bash
# Stage 100 M55b (goal 1, review r20 F7): the final series of the Statistics slide-ins fix (series-100-m55b.sh).
# Two builds, the arm is the build: A main (s100/dist-m100, bench/100-main) and B feat (s100/dist-f100,
# bench/100-feat). ABBA by build: four blocks main feat feat main, one build a block, the runs shuffled within it.
# Each block: chromium stats x2 and still x1, firefox stats x1, firefox0 (layout.frame_rate 0) stats x1; over the
# series Chromium stats 4 a side and still 2 a side, default Firefox and frame_rate 0 stats 2 a side. 80 sends + 60 s
# at rest each. `balanced` (checked, never changed; put back by the trap if anything changed it), own port 5511, no
# recorder. Hyprland's idle CPU on ws 9 before every block (STOP over 3 %) and after; STOP on battery. Starts only when
# GO-M55b exists and MEASURING does not; MEASURING exists from the first block to the end (the trap removes it).
# Run it from the bench/100-main worktree (the tools are the same on both bench branches; the build is the dist).
#   DRY=1: the plan and the time, nothing run.
# Reduce: node notes/research/latency/reduce-m55b.mjs m55b-main-r1 m55b-feat-r1 m55b-feat-r2 m55b-main-r2
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s100
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m55b.log
BLOCKS=(main-r1 feat-r1 feat-r2 main-r2)
RUNS_B=${RUNS_B:-"chromium:stats:2 chromium:still:1 firefox:stats:1 firefox0:stats:1"}
dist_of() { case $1 in main) echo dist-m100;; feat) echo dist-f100;; esac; }
if [ -n "$DRY" ]; then
  t=0
  for b in "${BLOCKS[@]}"; do
    out=$(env DRY=1 S93=$S BLOCK_NAME=m55b-$b ARM=${b%-r*} RUNS="$RUNS_B" notes/research/latency/series-100-m55b.sh) || exit 1
    echo "$out"
    t=$((t + $(echo "$out" | head -1 | sed -E 's/.*about ([0-9]+) min.*/\1/') + 1))
  done
  echo "M55b: ${#BLOCKS[@]} blocks, about $t min with the idle checks (Hyprland 12 s before and after each block)"
  exit 0
fi
for a in main feat; do
  d=$(dist_of $a)
  [ -f "$S/$d/index.html" ] && [ -s "$S/$d.commit" ] || { echo "ABORT: no $S/$d or its .commit" >&2; exit 1; }
done
grep -q '^bench/100-main ' "$S/dist-m100.commit" && grep -q '^bench/100-feat ' "$S/dist-f100.commit" || { echo "ABORT: the .commit files do not name bench/100-main and bench/100-feat" >&2; exit 1; }
[ -e "$S/GO-M55b" ] || { echo "ABORT: no $S/GO-M55b" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
echo "M55b $(date -Is) pid $$" > "$S/MEASURING"
trap 'rm -f "$S/MEASURING"; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
block() { # block <name> <arm>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get) before $1" | tee -a "$LOG"; exit 1; }
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1  $(state)  $h" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=$1 ARM=$2 DIST_NAME="$(dist_of "$2")" RUNS="$RUNS_B" NOTE="M55b arm $2" notes/research/latency/series-100-m55b.sh > "$S/$1.log" 2>&1 || { echo "ABORT: $1 failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
}
echo "# $(date -Is) M55b start  $(state)  A $(cat "$S/dist-m100.commit")  B $(cat "$S/dist-f100.commit")" | tee -a "$LOG"
for b in "${BLOCKS[@]}"; do block "m55b-$b" "${b%-r*}"; done
echo "# $(date -Is) M55b end  $(state)" | tee -a "$LOG"
node notes/research/latency/reduce-m55b.mjs $(printf 'm55b-%s ' "${BLOCKS[@]}") > "$S/m55b-reduced.txt" 2>&1
