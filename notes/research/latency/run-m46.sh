#!/bin/bash
# M46 (stage 98 goal 4): stepping in every mode. One build, dist-q98 (trial/98q = bench/98-feat + TRIAL98Q `q-all`);
# the arm by the trial flag: m = without q-all (main's behaviour: 'vsync' never stepped), f = with q-all (the pulse and
# the group fills stepped at 20 Hz in 'vsync' too). ABBA by arm (m r1, f r1, f r2, m r2); each block, shuffled: default
# Firefox and Chromium x still, pulse, group. 80 unprompted sends (text by time, reduce-m43.mjs), then 60 s idle (W, CPU).
# balanced (checked, never changed), weather off. Hyprland's idle CPU before and after every block. Own port 5496.
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s98
HYPR=/home/ole/proj/webcockpit/.claude/worktrees/trial-98/notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m46.log
[ -f "$S/dist-q98/index.html" ] || { echo "ABORT: no $S/dist-q98" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
trap 'powerprofilesctl set balanced' EXIT
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
for br in "m 1" "f 1" "f 2" "m 2"; do set -- $br; b=$1; r=$2; q=; [ $b = f ] && q=QALL=1
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  echo "# $(date +%T) block m46-$b-r$r  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=m46-$b-r$r DIST_NAME=dist-q98 TRIAL_BRANCH=trial/98q NOTE="M46 arm $b" $q ROUNDS=$r CLIENTS="firefox chromium" STATES="still pulse group" \
    notes/research/latency/series-98-m46.sh > $S/m46-$b-r$r.log 2>&1 || { echo "ABORT: m46-$b-r$r failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block m46-$b-r$r ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
done
Q_ALL=1 node notes/research/latency/reduce-m43.mjs m46-m-r1 m46-f-r1 m46-f-r2 m46-m-r2 > $S/m46-reduced.txt 2>&1
