#!/bin/bash
# Stage 99 M52 (goal 3, below 20 ms): is `gfx.vsync.compositor.unobserve-count` = 0 a settings tip for default
# Firefox? One build, dist-f99 (bench/99-feat, stepping in every browser); the arm is the pref (series-99-m52.sh).
# ABBA by arm on `balanced` (checked, never changed): A = the pref at its default, B = the pref 0. Own port 5509, no
# recorder. Hyprland's idle CPU on ws 9 before every block (STOP over 3 %) and after. Starts only when GO-M52 exists;
# the lock file MEASURING exists from the first block to the end (trap removes it).
#   default Firefox: still 2, pulse 3, group 2, bal 1 a block; night and cloudy 2+1 / 1+2 crossed
#     -> still 4, pulse 6, group 4, night 3, cloudy 3, balloons 2 a side;
#   Firefox frame_rate 0, a sanity check, 1 a side: pulse A in a1 / B in b1, still B in b1 / A in a2.
# Reduce: node notes/research/latency/reduce-m52.mjs m52-a-r1 m52-b-r1 m52-b-r2 m52-a-r2
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s99
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m52.log
[ -f "$S/dist-f99/index.html" ] || { echo "ABORT: no $S/dist-f99" >&2; exit 1; }
[ -e "$S/GO-M52" ] || { echo "ABORT: no $S/GO-M52" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
echo "M52 $(date -Is) pid $$" > "$S/MEASURING"
trap 'rm -f "$S/MEASURING"; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
block() { # block <name> <arm> <runs>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1  $(state)  $h" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=$1 DIST_NAME=dist-f99 ARM=$2 RUNS="$3" NOTE="M52" notes/research/latency/series-99-m52.sh > "$S/$1.log" 2>&1 || { echo "ABORT: $1 failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
}
A="firefox:still:2 firefox:pulse:3 firefox:group:2 firefox:bal:1"
B="firefoxu0:still:2 firefoxu0:pulse:3 firefoxu0:group:2 firefoxu0:bal:1"
echo "# $(date -Is) M52 start  $(state)" | tee -a "$LOG"
block m52-a-r1 default "$A firefox:night:2 firefox:cloudy:1 firefox0:pulse:1"
block m52-b-r1 u0 "$B firefoxu0:night:1 firefoxu0:cloudy:2 firefox0u0:pulse:1 firefox0u0:still:1"
block m52-b-r2 u0 "$B firefoxu0:night:2 firefoxu0:cloudy:1"
block m52-a-r2 default "$A firefox:night:1 firefox:cloudy:2 firefox0:still:1"
echo "# $(date -Is) M52 end  $(state)" | tee -a "$LOG"
node notes/research/latency/reduce-m52.mjs m52-a-r1 m52-b-r1 m52-b-r2 m52-a-r2 > "$S/m52-reduced.txt" 2>&1
