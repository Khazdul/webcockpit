#!/bin/bash
# Stage 101 M66 (ADR 0203 addendum): the account "working" mark still, main against feat/101-mark-still (run-m65.sh, sys0 only).
# Two bench builds (build-bench.mjs), each served with the fake account API (serve-bench.mjs): A main (s101/dist-ms-main,
# port 5683), B feat/101-mark-still (s101/dist-ms-feat, port 5684). ABBA by build: A-r1 B-r1 B-r2 A-r2. Each block:
# sys0 (system Firefox 161, layout.frame_rate 0) dialog and dialog-nomark (WIDE=1: r1 blocks also sys and chromium);
# the order shuffled. 40 s after 5 s settle, a fresh browser a run (account-mark-101.mjs: a real login each run).
# Hyprland's idle on ws 9 before (STOP over 3 %) and after each block; STOP on battery or a profile other than balanced;
# LockedHint and the guard (nothing outside the bench over 20 % of a core) before each run. The caller holds
# ~/.cache/webcockpit-latency/s101/MEASURING.
cd "$(dirname "$0")/../../../.." || exit 1
S=$HOME/.cache/webcockpit-latency/s101
OUT=$S/m66; mkdir -p "$OUT"
H=notes/research/latency/account-mark-101/account-mark-101.mjs
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
GUARD=notes/research/latency/guard-m61.sh
LOG=$S/m66.log
SECS=${SECS:-40} SETTLE=${SETTLE:-5}
[ -e "$S/MEASURING" ] || { echo "ABORT: the caller holds no MEASURING" >&2; exit 1; }
port_of() { case $1 in A) echo 5683;; B) echo 5684;; esac; }
dist_of() { case $1 in A) echo dist-ms-main;; B) echo dist-ms-feat;; esac; }
for a in A B; do curl -sf "http://localhost:$(port_of $a)/" | cmp -s - "$S/$(dist_of $a)/index.html" || { echo "ABORT: $(port_of $a) does not serve $(dist_of $a)" >&2; exit 1; }; done
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) ws=$(hyprctl activeworkspace | head -1 | cut -d' ' -f2) load=$(cut -d' ' -f1 /proc/loadavg)"; }
check() {
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get)" | tee -a "$LOG"; exit 1; }
}
block() { # block <arm> <round>
  local arm=$1 r=$2 out=$OUT/m66-$1-r$2.txt h runs
  check
  h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "STOP before $arm-r$r: $h" | tee -a "$LOG"; exit 1; }
  hyprctl dispatch "hl.dsp.focus({ workspace = 9 })" >/dev/null
  echo "# $(date +%T) block $arm-r$r $(cat "$S/$(dist_of $arm).commit")  $(state)  $h" | tee -a "$LOG" > "$out"
  pgrep -a 'firefox|chromium' | cut -c1-160 | sed 's/^/# running /' | tee -a "$LOG" >> "$out"
  runs="sys0:dialog sys0:dialog-nomark"
  [ -n "$WIDE" ] && [ "$r" = 1 ] && runs="$runs sys:dialog sys:dialog-nomark chromium:dialog chromium:dialog-nomark"
  for x in $(echo $runs | tr ' ' '\n' | shuf); do
    check
    bash "$GUARD" $$ | sed 's/^/# guard /' >> "$out" || { echo "STOP: guard before $arm-r$r $x" | tee -a "$LOG"; exit 1; }
    echo "# $(date +%T) $x $(state)" >> "$out"
    node $H --url "http://localhost:$(port_of $arm)/" --browser "${x%%:*}" --state "${x#*:}" --secs "$SECS" --settle "$SETTLE" >> "$out" 2>> "$OUT/m66-$arm-r$r.log" || { echo "ABORT: $x failed" | tee -a "$LOG"; exit 1; }
    tail -1 "$out" | cut -c1-220 | tee -a "$LOG"
  done
  echo "# $(date +%T) block $arm-r$r ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG" >> "$out"
  hyprctl dispatch "hl.dsp.focus({ workspace = 9 })" >/dev/null
}
echo "# $(date -Is) M66 start $(state)" | tee -a "$LOG"
for b in ${BLOCKS:-A:1 B:1 B:2 A:2}; do block "${b%:*}" "${b#*:}"; done
echo "# $(date -Is) M66 end $(state)" | tee -a "$LOG"
hyprctl dispatch "hl.dsp.focus({ workspace = 1 })" >/dev/null
