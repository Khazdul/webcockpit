#!/bin/bash
# Stage 100 M56 (goal 2): the movers that may hold the text in default play (series-100-m56.sh): the body vignette while
# resting or sleeping, fog, the map's frame per HP change. One build, dist-t100b (trial/100); the arm is the trial
# flag: none (as main), rest3 (rest-fps:3; rest and sleep), fog4 (fog-fps:4; fog, a screen), mhp (map-hp:off; fight).
# Clients chromium and firefox (default) in every state, firefox0 (layout.frame_rate 0) in rest only. ABBA-ish by arm:
# the blocks none trial | trial none (a trial block holds rest3, fog4 and mhp), every run shuffled within its block:
# two runs per cell, one a side. `balanced` (checked, never changed; put back by the trap if anything changed it), own
# port 5511, no recorder. Hyprland's idle CPU on ws 9 before every block (STOP over 3 %) and after; STOP on battery.
# Starts only when GO-M56 exists; the lock file MEASURING exists from the first block to the end (the trap removes it).
#   RUNS_A=n: runs per cell in each block (default 1).
#   DRY=1: the plan and the time, nothing run.
# Reduce: node notes/research/latency/reduce-m56.mjs m56-none-r1 m56-trial-r1 m56-trial-r2 m56-none-r2
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s100
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m56.log
K=${RUNS_A:-1}
BLOCKS=(none-r1 trial-r1 trial-r2 none-r2)
runs_of() { # runs_of <block>
  local arm=${1%-r*} out= c s
  for c in chromium firefox; do
    if [ "$arm" = none ]; then for s in stand rest sleep fog fight; do out="$out $c:$s.none:$K"; done
    else out="$out $c:rest.rest3:$K $c:sleep.rest3:$K $c:fog.fog4:$K $c:fight.mhp:$K"; fi
  done
  if [ "$arm" = none ]; then out="$out firefox0:rest.none:$K"; else out="$out firefox0:rest.rest3:$K"; fi
  echo "${out# }"
}
if [ -n "$DRY" ]; then
  t=0
  for b in "${BLOCKS[@]}"; do
    out=$(env DRY=1 S93=$S BLOCK_NAME=m56-$b RUNS="$(runs_of "$b")" notes/research/latency/series-100-m56.sh) || exit 1
    echo "$out"
    t=$((t + $(echo "$out" | head -1 | sed -E 's/.*about ([0-9]+) min.*/\1/') + 1))
  done
  echo "M56: ${#BLOCKS[@]} blocks, about $t min with the idle checks (Hyprland 12 s before and after each block)"
  exit 0
fi
[ -f "$S/dist-t100b/index.html" ] || { echo "ABORT: no $S/dist-t100b" >&2; exit 1; }
[ -e "$S/GO-M56" ] || { echo "ABORT: no $S/GO-M56" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
echo "M56 $(date -Is) pid $$" > "$S/MEASURING"
trap 'rm -f "$S/MEASURING"; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
block() { # block <name> <arm> <runs>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get) before $1" | tee -a "$LOG"; exit 1; }
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1  $(state)  $h" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=$1 DIST_NAME=dist-t100b RUNS="$3" NOTE="M56 arm $2" notes/research/latency/series-100-m56.sh > "$S/$1.log" 2>&1 || { echo "ABORT: $1 failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
}
echo "# $(date -Is) M56 start  $(state)" | tee -a "$LOG"
for b in "${BLOCKS[@]}"; do block "m56-$b" "${b%-r*}" "$(runs_of "$b")"; done
echo "# $(date -Is) M56 end  $(state)" | tee -a "$LOG"
node notes/research/latency/reduce-m56.mjs $(printf 'm56-%s ' "${BLOCKS[@]}") > "$S/m56-reduced.txt" 2>&1
