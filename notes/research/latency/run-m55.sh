#!/bin/bash
# Stage 100 M55 (goal 1): the Statistics pane's slide-ins against the text (series-100-m55.sh). One build, dist-t100
# (trial/100); the arm is the trial flag: none (as main), off (st-slide:off), step (st-slide:step). Clients chromium,
# firefox (default), firefox0 (layout.frame_rate 0). ABBA-ish by arm: one arm a block, the blocks none off step |
# step off none, the three clients shuffled within each block; the still control (no pane, no kills, arm none) in the
# two none blocks (chromium and firefox0 in the first, firefox in the last). `balanced` (checked, never changed; put
# back by the trap if anything changed it), own port 5510, no recorder. Hyprland's idle CPU on ws 9 before every
# block (STOP over 3 %) and after; STOP on battery. Starts only when GO-M55 exists; the lock file MEASURING exists
# from the first block to the end (the trap removes it).
#   RUNS_A=n: stats runs per client and arm in each block (default 1: 2 a side over the series); STILL=0: no control.
#   DRY=1: the plan and the time, nothing run.
# Reduce: node notes/research/latency/reduce-m55.mjs m55-none-r1 m55-off-r1 m55-step-r1 m55-step-r2 m55-off-r2 m55-none-r2
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s100
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m55.log
K=${RUNS_A:-1}
STILL=${STILL:-1}
BLOCKS=(none-r1 off-r1 step-r1 step-r2 off-r2 none-r2)
runs_of() { # runs_of <block>
  local arm=${1%-r*} r=${1#*-r} out=
  for c in chromium firefox firefox0; do out="$out $c:stats.$arm:$K"; done
  if [ "$STILL" = 1 ] && [ "$arm" = none ]; then
    if [ "$r" = 1 ]; then out="$out chromium:still.none firefox0:still.none"; else out="$out firefox:still.none"; fi
  fi
  echo "${out# }"
}
if [ -n "$DRY" ]; then
  t=0
  for b in "${BLOCKS[@]}"; do
    out=$(env DRY=1 S93=$S BLOCK_NAME=m55-$b RUNS="$(runs_of "$b")" notes/research/latency/series-100-m55.sh) || exit 1
    echo "$out"
    t=$((t + $(echo "$out" | head -1 | sed -E 's/.*about ([0-9]+) min.*/\1/') + 1))
  done
  echo "M55: ${#BLOCKS[@]} blocks, about $t min with the idle checks (Hyprland 12 s before and after each block)"
  exit 0
fi
[ -f "$S/dist-t100/index.html" ] || { echo "ABORT: no $S/dist-t100" >&2; exit 1; }
[ -e "$S/GO-M55" ] || { echo "ABORT: no $S/GO-M55" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
echo "M55 $(date -Is) pid $$" > "$S/MEASURING"
trap 'rm -f "$S/MEASURING"; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
block() { # block <name> <arm> <runs>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get) before $1" | tee -a "$LOG"; exit 1; }
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1  $(state)  $h" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=$1 DIST_NAME=dist-t100 RUNS="$3" NOTE="M55 arm $2" notes/research/latency/series-100-m55.sh > "$S/$1.log" 2>&1 || { echo "ABORT: $1 failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
}
echo "# $(date -Is) M55 start  $(state)" | tee -a "$LOG"
for b in "${BLOCKS[@]}"; do block "m55-$b" "${b%-r*}" "$(runs_of "$b")"; done
echo "# $(date -Is) M55 end  $(state)" | tee -a "$LOG"
node notes/research/latency/reduce-m55.mjs $(printf 'm55-%s ' "${BLOCKS[@]}") > "$S/m55-reduced.txt" 2>&1
