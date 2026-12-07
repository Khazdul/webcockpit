#!/bin/bash
# Stage 99 M50 (goal 3): why moving things hold the text. Three blocks (series-99-m50.sh), own port 5506, balanced
# (checked, never changed), weather off, no recorder:
#   m50t-m  dist-m99 (main: the pulse on the compositor in vsync browsers): Chromium still, pulse, pulse with
#           --double-buffer-compositing (traced); default Firefox pulse (profiled);
#   m50t-f  dist-f99 (stepping in every browser): Chromium pulse (traced); default Firefox still, pulse, and pulse
#           with gfx.vsync.compositor.unobserve-count = 1 (profiled);
#   m50b-f-r1  dist-f99: default Firefox with and without unobserve-count = 1, pulse twice each (ABBA), still once
#           each, 80 sends and 30 s at rest (reduce-m51.mjs reads it).
# Hyprland's idle CPU on ws 9 before every block (stop over 3 %) and after. The lock file MEASURING is the caller's.
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s99
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m50.log
for d in dist-m99 dist-f99; do [ -f "$S/$d/index.html" ] || { echo "ABORT: no $S/$d" >&2; exit 1; }; done
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
block() { # block <name> <dist> <part> <runs>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1  $(state)  $h" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=$1 DIST_NAME=$2 PART=$3 RUNS="$4" NOTE="M50" notes/research/latency/series-99-m50.sh > "$S/$1.log" 2>&1 || { echo "ABORT: $1 failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
}
echo "# $(date -Is) M50 start  $(state)" | tee -a "$LOG"
case " ${BLOCKS:-tm tf b} " in *" tm "*) block m50t-m dist-m99 traces "chromium:still chromium:pulse chromium:pulse:db firefox:pulse";; esac
case " ${BLOCKS:-tm tf b} " in *" tf "*) block m50t-f dist-f99 traces "chromium:pulse firefox:still firefox:pulse firefoxu1:pulse";; esac
case " ${BLOCKS:-tm tf b} " in *" b "*) block m50b-f-r1 dist-f99 bench "firefox:pulse:1 firefoxu1:pulse:1 firefox:still:1 firefoxu1:still:1 firefoxu1:pulse:2 firefox:pulse:2";; esac
# Added after the first three blocks (unobserve-count 1 changed nothing: the compositor never had more than two idle
# vsyncs between 20 Hz steps): unobserve-count 0, one profile and an ABBA pair against the default.
case " ${BLOCKS:-tm tf b} " in *" tu0 "*) block m50t-u0 dist-f99 traces "firefoxu0:pulse";; esac
case " ${BLOCKS:-tm tf b} " in *" c "*) block m50c-f-r1 dist-f99 bench "firefoxu0:pulse:1 firefox:pulse:1 firefox:pulse:2 firefoxu0:pulse:2";; esac
echo "# $(date -Is) M50 end  $(state)" | tee -a "$LOG"
