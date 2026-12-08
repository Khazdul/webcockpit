#!/bin/bash
# Stage 101 M61 (goal 3, ADR 0203): the six endless animations outside play, each shown alone, main against the change
# (endless-101.mjs, one state a fresh browser). Two builds, the arm is the build: A main (s101/dist-me101,
# bench/101-emain = main + the M61 tools) and B feat (s101/dist-fe101, bench/101-efeat = feat/101-step-endless + the
# same tools). ABBA by build: four blocks main-r1 feat-r1 feat-r2 main-r2, one build a block.
# Each block:
#   firefox0 (Playwright's Firefox, layout.frame_rate 0): the six (import account keycap reel poster perf) and the
#            baselines start (the start page with its sky frozen, ?skyFreeze: import, account and keycap sit over it,
#            frozen too, so each is shown alone) and cockpit (nothing endless: reel, poster and perf beside it), plus
#            start-sky (the start page with its sky running: what the sky costs there), each $SECS0 (40) s after
#            $SETTLE (5) s (cockpit and perf 8 s: Enter MUME's transition), the order shuffled per block
#   r1 blocks only: default firefox and chromium (the system's /usr/bin/chromium, Wayland), the same nine each
#            $SECS_D (20) s, each browser's order shuffled, the two browsers in a shuffled order after firefox0
# Per state: package W (RAPL), the browser's CPU % (all its processes), the verify (the endless animations' play state
# and moves a second, the page's rAF a second, the quiet page's counters), the window's size, battery and lock.
# Headed, the page filling the browser's window as Hyprland tiles it on workspace 9 (focused for the block, put back
# at the end), brightness 10 (as the series; put back), `balanced` (checked, never changed; put back by the trap if
# anything changed it), own port 5521 (a NOISO vite preview of the block's dist, started and checked here), no
# recorder. Hyprland's idle CPU on ws 9 before every block (STOP over 3 %) and after; STOP on battery; `LockedHint`
# with every block and every state (reduce-m61 drops a state measured locked). Starts only when GO-M61 exists and
# MEASURING does not (taken atomically, set -C: it refuses to start if the file exists); MEASURING exists from the
# start to the end (the trap removes it). Before each state the guard (guard-m61.sh, review r29 F3): any process
# outside the bench above 20 % of a core over 5 s makes it wait 60 s and look again, at most 10 times, then STOP;
# each look is in the block's file (`# guard`), the busy ones in the log too.
# Run it from the bench/101-emain worktree (the tools are the same on both bench branches; the build is the dist).
#   DRY=1: the plan and the time, nothing run.
# Reduce: node notes/research/latency/reduce-m61.mjs m61-main-r1 m61-feat-r1 m61-feat-r2 m61-main-r2
cd "$(dirname "$0")/../../.." || exit 1
S=$HOME/.cache/webcockpit-latency/s101
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
H=notes/research/latency/endless-101.mjs
LOG=$S/m61.log
PORT=5521
[ "$PORT" != 5173 ] || exit 1
BLOCKS=(${BLOCKS:-main-r1 feat-r1 feat-r2 main-r2})
STATES=${STATES:-"import account keycap reel poster perf start start-sky cockpit"}
SECS0=${SECS0:-40} SECS_D=${SECS_D:-20} SETTLE=${SETTLE:-5}
# Seconds a state costs beyond settle + secs (the browser's start, opening the state, two 1 s verifies, the close):
# measured in the smoke (2026-12-08: 3.3-4.5 s, rounded up). cockpit and perf settle at least 8 s (settle_of).
# Each harness run (one browser's eight states) adds about 5 s (node, the first launch): GROUP.
# The guard (guard-m61.sh, r29 F3) adds its 5 s sample before each state (more when it must wait); the sky nudge 2 s.
over() { case $1 in start|start-sky|account) echo $((4 + 5 + 2));; poster) echo $((6 + 5 + 2));; *) echo $((5 + 5 + 2));; esac; }
GROUP=5
OUT_PREFIX=${OUT_PREFIX:-m61}
BRIGHT_FILE=$HOME/.cache/webcockpit-latency/brightness.saved
dist_of() { case $1 in main) echo dist-me101;; feat) echo dist-fe101;; esac; }
settle_of() { case $1 in cockpit|perf) [ "$SETTLE" -ge 8 ] && echo "$SETTLE" || echo 8;; *) echo "$SETTLE";; esac; }
state_secs() { local t=0 s; for s in $STATES; do t=$((t + $1 + $(over "$s") + $(settle_of "$s"))); done; echo $t; }
if [ -n "$DRY" ]; then
  t=0
  for b in "${BLOCKS[@]}"; do
    bt=$((26 + 3 + GROUP + $(state_secs "$SECS0")))
    echo "$OUT_PREFIX-$b ($(dist_of "${b%-r*}")): firefox0 $(echo $STATES | wc -w) states x ${SECS0} s, settle ${SETTLE} s, shuffled: $(echo $STATES | tr ' ' '\n' | shuf | paste -sd' ')"
    case $b in *-r1)
      echo "  + firefox, chromium (shuffled order) each $(echo $STATES | wc -w) states x ${SECS_D} s, shuffled"
      bt=$((bt + 2 * ($(state_secs "$SECS_D") + GROUP)));;
    esac
    echo "  about $((bt / 60)) min $((bt % 60)) s (with Hyprland's idle 13 s before and after)"
    t=$((t + bt))
  done
  echo "M61: ${#BLOCKS[@]} blocks, about $((t / 60)) min ($(date +%T) -> $(date -d "+$t seconds" +%T) if started now)"
  exit 0
fi
for a in main feat; do
  d=$(dist_of $a)
  [ -f "$S/$d/index.html" ] && [ -s "$S/$d.commit" ] || { echo "ABORT: no $S/$d or its .commit" >&2; exit 1; }
done
[ -n "$SMOKE" ] || { grep -q '^bench/101-emain ' "$S/dist-me101.commit" && grep -q '^bench/101-efeat ' "$S/dist-fe101.commit"; } || { echo "ABORT: the .commit files do not name bench/101-emain and bench/101-efeat" >&2; exit 1; }
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
if [ -z "$SMOKE" ]; then
  [ -e "$S/GO-M61" ] || { echo "ABORT: no $S/GO-M61" >&2; exit 1; }
  [ "$(locked)" = no ] || { echo "ABORT: the screen is locked (LockedHint=$(locked))" >&2; exit 1; }
else
  # SMOKE=1 (not a measurement): the caller holds MEASURING; LOG and outputs under $S/m61-smoke.
  [ -e "$S/MEASURING" ] || { echo "ABORT: SMOKE=1 wants the caller's MEASURING" >&2; exit 1; }
  S_OUT=$S/m61-smoke; mkdir -p "$S_OUT"; LOG=$S_OUT/m61-smoke.log
fi
S_OUT=${S_OUT:-$S}
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "ABORT: on battery" >&2; exit 1;; esac
[ -z "$(ss -ltnH "sport = :$PORT")" ] || { echo "ABORT: port $PORT is taken" >&2; exit 1; }
[ -x /usr/bin/chromium ] || { echo "ABORT: no /usr/bin/chromium" >&2; exit 1; }
PREVIEW_PID= INHIBIT_PID= WS_SAVED=
cleanup() {
  trap - EXIT INT TERM
  [ -z "$PREVIEW_PID" ] || kill "$PREVIEW_PID" 2>/dev/null
  [ -z "$INHIBIT_PID" ] || kill "$INHIBIT_PID" 2>/dev/null
  if [ -s "$BRIGHT_FILE" ] && brightnessctl set "$(cat "$BRIGHT_FILE")" >/dev/null 2>&1; then rm -f "$BRIGHT_FILE"; else echo "brightness NOT restored; the value is in $BRIGHT_FILE" >&2; fi
  [ -z "$WS_SAVED" ] || hyprctl dispatch "hl.dsp.focus({ workspace = $WS_SAVED })" >/dev/null
  [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced
  [ -n "$SMOKE" ] || rm -f "$S/MEASURING"
}
if [ -z "$SMOKE" ]; then
  ( set -C; echo "M61 $(date -Is) pid $$" > "$S/MEASURING" ) 2>/dev/null || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
fi
trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) ws=$(hyprctl activeworkspace | head -1 | cut -d' ' -f2) load=$(cut -d' ' -f1 /proc/loadavg)"; }
systemd-inhibit --what=idle:sleep --who=wcbench-m61 --why=measurements sleep 7200 >/dev/null 2>&1 &
INHIBIT_PID=$!
[ -s "$BRIGHT_FILE" ] || brightnessctl g > "$BRIGHT_FILE"
brightnessctl set 10 >/dev/null 2>&1
WS_SAVED=$(hyprctl activeworkspace | head -1 | cut -d' ' -f2)
hyprctl dispatch "hl.dsp.focus({ workspace = 9 })" >/dev/null
preview() { # preview <dist dir>: a NOISO vite preview of it on $PORT, its index.html checked
  node node_modules/vite/bin/vite.js preview --outDir "$1" --port $PORT --strictPort --config notes/research/latency/preview-noiso.config.mjs > "$S_OUT/preview-m61.log" 2>&1 &
  PREVIEW_PID=$!
  for _ in $(seq 100); do curl -sf "http://localhost:$PORT/" -o /dev/null && break; sleep 0.1; done
  curl -sf "http://localhost:$PORT/" | cmp -s - "$1/index.html" || { echo "ABORT: the preview on $PORT does not serve $1" | tee -a "$LOG"; exit 1; }
}
harness() { # harness <out> <browser> <secs> [env]: the states shuffled, one harness run
  local out=$1 kind=$2 secs=$3 order; order=$(echo $STATES | tr ' ' '\n' | shuf | paste -sd,)
  echo "# $(date +%T) $kind order $order  $(state)" | tee -a "$LOG" >> "$out.txt"
  local n0; n0=$(wc -l < "$out.txt")
  WC_CHROMIUM=/usr/bin/chromium node $H --dist "$DIST" --port $PORT --browsers "$kind" --states "$order" --secs "$secs" --settle "$SETTLE" --fill --lock-held --guard notes/research/latency/guard-m61.sh >> "$out.txt" 2>> "$out.log" || { tail -n +"$n0" "$out.txt" | grep -E '^# guard .*(BUSY|STOP)' >> "$LOG"; echo "ABORT: $out $kind failed ($out.log)" | tee -a "$LOG"; exit 1; }
  tail -n +"$n0" "$out.txt" | grep -E '^# guard .*(BUSY|STOP)' >> "$LOG"
}
block() { # block <name> <arm>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get) before $1" | tee -a "$LOG"; exit 1; }
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  DIST=$S/$(dist_of "$2")
  local out=$S_OUT/$1
  : > "$out.txt"; : > "$out.log"
  echo "# $(date +%T) block $1 $DIST = $(cat "$DIST.commit")  $(state)  $h" | tee -a "$LOG" >> "$out.txt"
  preview "$DIST"
  harness "$out" firefox0 "$SECS0"
  case $1 in *-r1) for k in $(printf 'firefox\nchromium\n' | shuf); do harness "$out" "$k" "$SECS_D"; done;; esac
  kill "$PREVIEW_PID" 2>/dev/null; wait "$PREVIEW_PID" 2>/dev/null; PREVIEW_PID=
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG" >> "$out.txt"
}
echo "# $(date -Is) M61 start  $(state)  A $(cat "$S/dist-me101.commit")  B $(cat "$S/dist-fe101.commit")  harness $(git rev-parse --short HEAD)" | tee -a "$LOG"
for b in "${BLOCKS[@]}"; do block "$OUT_PREFIX-$b" "${b%-r*}"; done
echo "# $(date -Is) M61 end  $(state)" | tee -a "$LOG"
M61_ROOT=$S_OUT node notes/research/latency/reduce-m61.mjs $(printf "$OUT_PREFIX-%s " "${BLOCKS[@]}") > "$S_OUT/$OUT_PREFIX-reduced.txt" 2>&1
