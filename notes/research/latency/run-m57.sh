#!/bin/bash
# Stage 100 M57 (goal 3): does `gfx.vsync.compositor.unobserve-count` = 0 add anything on top of `layout.frame_rate` 0?
# One build, s100/dist-q100 (bench/100-m57: main + the BENCH95/96/98 src hooks of bench/99-feat, 6d37074c 45b310da a5f18fea: wx-sky, bal, tm-warn, WC_GROUP_HZ); the arm is the pref
# (series-99-m52.sh's firefox0 / firefox0u0). ABBA by arm on `balanced` (checked, never changed), port 5513, no
# recorder. States still, pulse, night, cloudy (M52's). 3 runs a side each: a-r1 b-r1 b-r2 a-r2 with 2+1 / 1+2 crossed.
# Hyprland's idle CPU on ws 9 before every block (STOP over 3 %) and after. Needs GO-M57; MEASURING lock (trap).
# Reduce: node notes/research/latency/reduce-m52.mjs m57-a-r1 m57-b-r1 m57-b-r2 m57-a-r2 with M52_ROOT=~/.cache/webcockpit-latency/s100.
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s100
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m57.log
[ -f "$S/dist-q100/index.html" ] || { echo "ABORT: no $S/dist-q100" >&2; exit 1; }
[ -e "$S/GO-M57" ] || { echo "ABORT: no $S/GO-M57" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
echo "M57 $(date -Is) pid $$" > "$S/MEASURING"
trap 'rm -f "$S/MEASURING"; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
block() { # block <name> <arm> <runs>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1  $(state)  $h" | tee -a "$LOG"
  env S93=$S M52_PORT=5513 BLOCK_NAME=$1 DIST_NAME=dist-q100 ARM=$2 RUNS="$3" NOTE="M57" notes/research/latency/series-99-m52.sh > "$S/$1.log" 2>&1 || { echo "ABORT: $1 failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
}
echo "# $(date -Is) M57 start  $(state)" | tee -a "$LOG"
block m57-a-r1 fr0 "firefox0:still:2 firefox0:pulse:2 firefox0:night:1 firefox0:cloudy:2"
block m57-b-r1 fr0u0 "firefox0u0:still:1 firefox0u0:pulse:1 firefox0u0:night:2 firefox0u0:cloudy:1"
block m57-b-r2 fr0u0 "firefox0u0:still:2 firefox0u0:pulse:2 firefox0u0:night:1 firefox0u0:cloudy:2"
block m57-a-r2 fr0 "firefox0:still:1 firefox0:pulse:1 firefox0:night:2 firefox0:cloudy:1"
echo "# $(date -Is) M57 end  $(state)" | tee -a "$LOG"
