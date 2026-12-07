#!/bin/bash
# Stage 99 M51 (goal 3): the final series of stepping the pulse and the group fills at 20 Hz in every browser
# (feat/99-step-all, ADR 0198). Two builds that differ only by the change: dist-m99 (bench/99-main) and dist-f99
# (bench/99-feat). ABBA (m f f m) on `balanced`, then ABBA on `performance` (series-99-m51.sh PROFILE=performance: the
# lib switches inside each block and puts the saved profile back at its end; this script's trap restores `balanced`
# whatever happens). Own port 5507, weather off, no recorder. Hyprland's idle CPU on ws 9 before every block (STOP over
# 3 %) and after. The lock file MEASURING exists from the first block to the end (trap removes it).
#   balanced, each block (shuffled): default Firefox pulse x3, group x3, still, heavy; Chromium pulse and group 1+2 or
#     2+1 (3 a side over the four blocks, the two patterns crossed), still, heavy; Firefox frame_rate 0 pulse, group.
#     -> default Firefox pulse/group 6 a side, Chromium pulse/group 3 a side, the rest 2 a side.
#   performance, each block: default Firefox and Chromium pulse, group -> 2 a side.
# Reduce: node notes/research/latency/reduce-m51.mjs m51-m-r1 m51-f-r1 m51-f-r2 m51-m-r2 (and m51p-*).
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s99
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m51.log
for d in dist-m99 dist-f99; do [ -f "$S/$d/index.html" ] || { echo "ABORT: no $S/$d" >&2; exit 1; }; done
[ -e "$S/GO-M51" ] || { echo "ABORT: no $S/GO-M51" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
echo "M51 $(date -Is) pid $$" > "$S/MEASURING"
trap 'rm -f "$S/MEASURING"; powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
block() { # block <name> <dist> <profile> <runs>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1  $(state)  $h" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=$1 DIST_NAME=$2 PROFILE=$3 RUNS="$4" NOTE="M51 $3" notes/research/latency/series-99-m51.sh > "$S/$1.log" 2>&1 || { echo "ABORT: $1 failed" | tee -a "$LOG"; exit 1; }
  [ "$(powerprofilesctl get)" = balanced ] || { echo "# profile $(powerprofilesctl get) after $1: set balanced" | tee -a "$LOG"; powerprofilesctl set balanced; }
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
}
BAL="firefox:pulse:3 firefox:group:3 firefox:still firefox:heavy chromium:still chromium:heavy firefox0:pulse firefox0:group"
C12="chromium:pulse:1 chromium:group:2"
C21="chromium:pulse:2 chromium:group:1"
PERF="firefox:pulse firefox:group chromium:pulse chromium:group"
echo "# $(date -Is) M51 start  $(state)" | tee -a "$LOG"
case " ${BLOCKS:-b p} " in *" b "*)
  block m51-m-r1 dist-m99 balanced "$BAL $C12"
  block m51-f-r1 dist-f99 balanced "$BAL $C21"
  block m51-f-r2 dist-f99 balanced "$BAL $C12"
  block m51-m-r2 dist-m99 balanced "$BAL $C21";;
esac
case " ${BLOCKS:-b p} " in *" p "*)
  block m51p-m-r1 dist-m99 performance "$PERF"
  block m51p-f-r1 dist-f99 performance "$PERF"
  block m51p-f-r2 dist-f99 performance "$PERF"
  block m51p-m-r2 dist-m99 performance "$PERF";;
esac
echo "# $(date -Is) M51 end  $(state)" | tee -a "$LOG"
node notes/research/latency/reduce-m51.mjs m51-m-r1 m51-f-r1 m51-f-r2 m51-m-r2 > "$S/m51-reduced.txt" 2>&1
node notes/research/latency/reduce-m51.mjs m51p-m-r1 m51p-f-r1 m51p-f-r2 m51p-m-r2 > "$S/m51p-reduced.txt" 2>&1
