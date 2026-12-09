#!/bin/bash
# Stage 101, the demos (the owner's addition of 2026-12-09): the demo scenes' cost (demos-101.mjs, one fresh browser a
# run). Two production builds: A main + the bench (s101/dist-dm101, port 5671), B the fix (s101/dist-df101, port 5672);
# the previews are started here and checked against their index.html.
#   PHASE=pre   A only, one block: each scene as the demo and with its caption hidden (nocap: the same weather, pins
#               and events), and the weathers by GMCP without a demo (wx); sys0 all, sys and chromium a subset.
#   PHASE=m64   (default) ABBA by build, blocks A:1 B:1 B:2 A:2: sys0 demo:rain demo:sunrise demo:all; r1 blocks also
#               sys and chromium demo:rain demo:all; the block's order shuffled.
# Hyprland's idle on ws 9 before (STOP over 3 %) and after each block; STOP on battery or a profile other than
# balanced; LockedHint, the guard (r29 F3) before each run; every browser on the machine at a block's start (r32 F8).
# ONLY=<regex>: only the runs matching it (a rerun).
# The caller holds ~/.cache/webcockpit-latency/s101/MEASURING. Never port 5173.
cd "$(dirname "$0")/../../.." || exit 1
S=$HOME/.cache/webcockpit-latency/s101
PHASE=${PHASE:-m64}
OUT=$S/demos; mkdir -p "$OUT"
H=notes/research/latency/demos-101.mjs
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
GUARD=notes/research/latency/guard-m61.sh
LOG=$S/$PHASE.log
[ -e "$S/MEASURING" ] || { echo "ABORT: the caller holds no MEASURING" >&2; exit 1; }
port_of() { case $1 in A) echo 5671;; B) echo 5672;; esac; }
dist_of() { case $1 in A) echo dist-dm101;; B) echo dist-df101;; esac; }
ARMS="A"; [ "$PHASE" = m64 ] && ARMS="A B"
PIDS=()
trap 'kill "${PIDS[@]}" 2>/dev/null; hyprctl dispatch "hl.dsp.focus({ workspace = 1 })" >/dev/null' EXIT
for a in $ARMS; do
  node node_modules/vite/bin/vite.js preview --outDir "$S/$(dist_of $a)" --port "$(port_of $a)" --strictPort --config notes/research/latency/preview-noiso.config.mjs > "$OUT/preview-$PHASE-$a.log" 2>&1 & PIDS+=($!)
done
for a in $ARMS; do
  for i in $(seq 50); do curl -sf "http://localhost:$(port_of $a)/" > /dev/null && break; sleep 0.2; done
  curl -sf "http://localhost:$(port_of $a)/" | cmp -s - "$S/$(dist_of $a)/index.html" || { echo "ABORT: $(port_of $a) does not serve $(dist_of $a)" >&2; exit 1; }
done
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) ws=$(hyprctl activeworkspace | head -1 | cut -d' ' -f3) load=$(cut -d' ' -f1 /proc/loadavg)"; }
check() {
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get)" | tee -a "$LOG"; exit 1; }
}
runs_of() { # runs_of <round>
  if [ "$PHASE" = pre ]; then
    local x
    for x in demo nocap; do for s in rain snow birds sunrise sunset all; do echo "sys0@$x:$s"; done; done
    for x in heavy:day rain:day snow:day clear:day clear:night; do echo "sys0@wx:$x"; done
    for b in sys chromium; do
      for x in demo:rain nocap:rain demo:sunrise nocap:sunrise demo:all nocap:all wx:heavy:day wx:clear:day wx:clear:night; do echo "$b@$x"; done
    done
  else
    for s in rain sunrise all; do echo "sys0@demo:$s"; done
    [ "$1" = 1 ] && for b in sys chromium; do for s in rain all; do echo "$b@demo:$s"; done; done
  fi
}
block() { # block <arm> <round>
  local arm=$1 r=$2 out=$OUT/$PHASE-$1-r$2.txt h x
  check
  h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "STOP before $arm-r$r: $h" | tee -a "$LOG"; exit 1; }
  hyprctl dispatch "hl.dsp.focus({ workspace = 9 })" >/dev/null
  echo "# $(date +%T) block $PHASE $arm-r$r $(cat "$S/$(dist_of $arm).commit")  $(state)  $h" | tee -a "$LOG" > "$out"
  pgrep -a 'firefox|chromium' | cut -c1-160 | sed 's/^/# running /' | tee -a "$LOG" >> "$out"
  for x in $(runs_of "$r" | grep -E -- "${ONLY:-.}" | shuf); do
    check
    bash "$GUARD" $$ | sed 's/^/# guard /' >> "$out" || { echo "STOP: guard before $arm-r$r $x" | tee -a "$LOG"; exit 1; }
    echo "# $(date +%T) $x $(state)" >> "$out"
    node $H --url "http://localhost:$(port_of $arm)/" --browser "${x%%@*}" --state "${x#*@}" --secs 30 --settle 10 --mport 5679 --wsport 5678 >> "$out" 2>> "$OUT/$PHASE-$arm-r$r.log" || { echo "ABORT: $x failed" | tee -a "$LOG"; exit 1; }
    tail -1 "$out" | cut -c1-200 | tee -a "$LOG"
  done
  echo "# $(date +%T) block $arm-r$r ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG" >> "$out"
  hyprctl dispatch "hl.dsp.focus({ workspace = 9 })" >/dev/null
}
echo "# $(date -Is) $PHASE start $(state)" | tee -a "$LOG"
if [ "$PHASE" = pre ]; then BL=${BLOCKS:-A:1}; else BL=${BLOCKS:-A:1 B:1 B:2 A:2}; fi
for b in $BL; do block "${b%:*}" "${b#*:}"; done
echo "# $(date -Is) $PHASE end $(state)" | tee -a "$LOG"
