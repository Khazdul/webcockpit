#!/bin/bash
# Stage 101 M63 (ADR 0199's addendum): the start page with its sky as is, main against the sky's probe
# (feat/101-sky-clock). Two production builds, the arm is the build: A main (s101/dist-skm101, port 5661), B the fix
# (s101/dist-skf101, port 5662); the previews are started here and checked against their index.html. ABBA by build:
# blocks A-r1 B-r1 B-r2 A-r2. Each block: sys0 (system Firefox 161, layout.frame_rate 0) start-sky; r1 blocks also sys
# (default) and chromium (/usr/bin/chromium) start-sky; the block's order shuffled. 40 s after 5 s settle, one fresh
# browser a run (sky-clock-101.mjs; Marionette on 5669); r1's sys0 runs keep a screenshot (the look). Hyprland's idle
# on ws 9 before (STOP over 3 %) and after each block; STOP on battery or a profile other than balanced; LockedHint and
# the guard (r29 F3) before each run. The caller holds ~/.cache/webcockpit-latency/s101/MEASURING. Never port 5173.
cd "$(dirname "$0")/../../.." || exit 1
S=$HOME/.cache/webcockpit-latency/s101
OUT=$S/m63; mkdir -p "$OUT"
H=notes/research/latency/sky-clock-101.mjs
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
GUARD=${GUARD:-notes/research/latency/guard-m61.sh}
LOG=$S/m63.log
SECS=${SECS:-40} SETTLE=${SETTLE:-5}
[ -e "$S/MEASURING" ] || { echo "ABORT: the caller holds no MEASURING" >&2; exit 1; }
port_of() { case $1 in A) echo 5661;; B) echo 5662;; esac; }
dist_of() { case $1 in A) echo dist-skm101;; B) echo dist-skf101;; esac; }
PIDS=()
trap 'kill "${PIDS[@]}" 2>/dev/null' EXIT
for a in A B; do
  node_modules/.bin/vite preview --outDir "$S/$(dist_of $a)" --port "$(port_of $a)" --strictPort > "$OUT/preview-$a.log" 2>&1 & PIDS+=($!)
done
for a in A B; do
  for i in $(seq 50); do curl -sf "http://localhost:$(port_of $a)/" > /dev/null && break; sleep 0.2; done
  curl -sf "http://localhost:$(port_of $a)/" | cmp -s - "$S/$(dist_of $a)/index.html" || { echo "ABORT: $(port_of $a) does not serve $(dist_of $a)" >&2; exit 1; }
done
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) ws=$(hyprctl activeworkspace | head -1 | cut -d' ' -f3) load=$(cut -d' ' -f1 /proc/loadavg)"; }
check() {
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get)" | tee -a "$LOG"; exit 1; }
}
block() { # block <arm> <round>
  local arm=$1 r=$2 out=$OUT/m63-$1-r$2.txt h runs shot
  check
  h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "STOP before $arm-r$r: $h" | tee -a "$LOG"; exit 1; }
  hyprctl dispatch "hl.dsp.focus({ workspace = 9 })" >/dev/null
  echo "# $(date +%T) block $arm-r$r $(cat "$S/$(dist_of $arm).commit")  $(state)  $h" | tee -a "$LOG" > "$out"
  # every browser on the machine at the block's start (r32 F8, r33 F7: no browser left from an earlier probe)
  pgrep -a 'firefox|chromium' | cut -c1-160 | sed 's/^/# running /' | tee -a "$LOG" >> "$out"
  runs="sys0:start-sky"
  [ "$r" = 1 ] && runs="$runs sys:start-sky chromium:start-sky"
  for x in $(echo $runs | tr ' ' '\n' | shuf); do
    check
    bash "$GUARD" $$ | sed 's/^/# guard /' >> "$out" || { echo "STOP: guard before $arm-r$r $x" | tee -a "$LOG"; exit 1; }
    echo "# $(date +%T) $x $(state)" >> "$out"
    shot=(); [ "$r" = 1 ] && [ "${x%%:*}" = sys0 ] && shot=(--shot "$OUT/m63-$arm-sys0.png")
    node $H --url "http://localhost:$(port_of $arm)/" --browser "${x%%:*}" --state "${x#*:}" --secs "$SECS" --settle "$SETTLE" --mport 5669 "${shot[@]}" >> "$out" 2>> "$OUT/m63-$arm-r$r.log" || { echo "ABORT: $x failed" | tee -a "$LOG"; exit 1; }
    tail -1 "$out" | cut -c1-260 | tee -a "$LOG"
  done
  echo "# $(date +%T) block $arm-r$r ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG" >> "$out"
  hyprctl dispatch "hl.dsp.focus({ workspace = 9 })" >/dev/null
}
echo "# $(date -Is) M63 start $(state)" | tee -a "$LOG"
for b in ${BLOCKS:-A:1 B:1 B:2 A:2}; do block "${b%:*}" "${b#*:}"; done
echo "# $(date -Is) M63 end $(state)" | tee -a "$LOG"
