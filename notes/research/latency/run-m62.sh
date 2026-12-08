#!/bin/bash
# Stage 101 M62 (ADR 0204): the start page at rest, main against the sheen on the quiet page's steps.
# Two builds, the arm is the build: A main (s101/dist-st101, port 5631), B feat/101-start-still (s101/dist-ss101,
# port 5632), both previews already up (checked against their index.html). ABBA by build: blocks A-r1 B-r1 B-r2 A-r2.
# Each block: sys0 (system Firefox 161, layout.frame_rate 0) start and start-sky; r1 blocks also sys (default) and
# chromium (/usr/bin/chromium) start and start-sky; the block's order shuffled. 40 s after 5 s settle, one fresh
# browser a run (start-still-101.mjs). Hyprland's idle on ws 9 before (STOP over 3 %) and after each block; STOP on
# battery or a profile other than balanced; LockedHint and the guard (r29 F3: nothing outside the bench over 20 % of
# a core) before each run. The caller holds ~/.cache/webcockpit-latency/s101/MEASURING, ws 9 and brightness.
cd "$(dirname "$0")/../../.." || exit 1
S=$HOME/.cache/webcockpit-latency/s101
OUT=$S/m62; mkdir -p "$OUT"
H=notes/research/latency/start-still-101.mjs
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
GUARD=${GUARD:-notes/research/latency/guard-m61.sh}
LOG=$S/m62.log
SECS=${SECS:-40} SETTLE=${SETTLE:-5}
[ -e "$S/MEASURING" ] || { echo "ABORT: the caller holds no MEASURING" >&2; exit 1; }
port_of() { case $1 in A) echo 5631;; B) echo 5632;; esac; }
dist_of() { case $1 in A) echo dist-st101;; B) echo dist-ss101;; esac; }
for a in A B; do curl -sf "http://localhost:$(port_of $a)/" | cmp -s - "$S/$(dist_of $a)/index.html" || { echo "ABORT: $(port_of $a) does not serve $(dist_of $a)" >&2; exit 1; }; done
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) ws=$(hyprctl activeworkspace | head -1 | cut -d' ' -f2) load=$(cut -d' ' -f1 /proc/loadavg)"; }
check() {
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get)" | tee -a "$LOG"; exit 1; }
}
block() { # block <arm> <round>
  local arm=$1 r=$2 out=$OUT/m62-$1-r$2.txt h runs
  check
  h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "STOP before $arm-r$r: $h" | tee -a "$LOG"; exit 1; }
  hyprctl dispatch "hl.dsp.focus({ workspace = 9 })" >/dev/null
  echo "# $(date +%T) block $arm-r$r $(cat "$S/$(dist_of $arm).commit")  $(state)  $h" | tee -a "$LOG" > "$out"
  # r32 F8: any browser already running at the block's start (a stray probe Firefox would add its idle cost)
  pgrep -a 'firefox|chromium' | cut -c1-160 | sed 's/^/# running /' | tee -a "$LOG" >> "$out"
  runs="sys0:start sys0:start-sky"
  [ "$r" = 1 ] && runs="$runs sys:start sys:start-sky chromium:start chromium:start-sky"
  for x in $(echo $runs | tr ' ' '\n' | shuf); do
    check
    bash "$GUARD" $$ | sed 's/^/# guard /' >> "$out" || { echo "STOP: guard before $arm-r$r $x" | tee -a "$LOG"; exit 1; }
    echo "# $(date +%T) $x $(state)" >> "$out"
    node $H --url "http://localhost:$(port_of $arm)/" --browser "${x%%:*}" --state "${x#*:}" --secs "$SECS" --settle "$SETTLE" >> "$out" 2>> "$OUT/m62-$arm-r$r.log" || { echo "ABORT: $x failed" | tee -a "$LOG"; exit 1; }
    tail -1 "$out" | cut -c1-200 | tee -a "$LOG"
  done
  echo "# $(date +%T) block $arm-r$r ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG" >> "$out"
  hyprctl dispatch "hl.dsp.focus({ workspace = 9 })" >/dev/null
}
echo "# $(date -Is) M62 start $(state)" | tee -a "$LOG"
for b in ${BLOCKS:-A:1 B:1 B:2 A:2}; do block "${b%:*}" "${b#*:}"; done
echo "# $(date -Is) M62 end $(state)" | tee -a "$LOG"
