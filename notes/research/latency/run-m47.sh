#!/bin/bash
# M47 (stage 98 goal 4; TRIAL98B, trial code): the balloons' watts, invisible changes only. One build, dist-b98
# (trial/98b); the arm is the trial flag. Pixel check first (pix-98b.mjs): bal-sc and bal-sc:rig changed pixels and are
# dropped, bal-nouse is 0 px. Two blocks: r1 in ARMS' order, r2 reversed (ABBA). balanced (checked, never changed),
# weather on, wx-sky:quiet, clock day, bal:10, 80 sends then 60 s idle. Hyprland idle before and after every block. Port 5499.
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s98
HYPR=/home/ole/proj/webcockpit/.claude/worktrees/trial-98/notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m47.log
ARMS=${ARMS:-"firefox:none firefox:nouse firefox:ceil chromium:none chromium:nouse firefox0:none firefox0:nouse"}
[ -f "$S/dist-b98/index.html" ] || { echo "ABORT: no $S/dist-b98" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
trap 'powerprofilesctl set balanced' EXIT
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
for br in "1 fwd" "2 rev"; do set -- $br; r=$1; o=$2
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  echo "# $(date +%T) block m47-r$r  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=m47-r$r DIST_NAME=dist-b98 TRIAL_BRANCH=trial/98b NOTE="M47 r$r $o" ORDER=$o ROUND=$r ARMS="$ARMS" \
    notes/research/latency/series-98-m47.sh > $S/m47-r$r.log 2>&1 || { echo "ABORT: m47-r$r failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block m47-r$r ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
done
node notes/research/latency/reduce-m47.mjs m47-r1 m47-r2 > $S/m47-reduced.txt 2>&1
