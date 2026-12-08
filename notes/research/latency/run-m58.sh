#!/bin/bash
# Stage 100 M58 (review r20 F3): the Statistics list's overlay scrollbar (series-100-m58.sh). One build,
# s100/dist-s100 (trial/100s); arms none, quiet (WC_TRIAL=st-bar:quiet) and nobar (Firefox's overlay scrollbars off,
# the ceiling). Three blocks of five runs in an ABBA-ish order (each arm early, middle and late once):
#   r1  firefox none, firefox0 none, firefox quiet, firefox0 quiet, firefox nobar
#   r2  chromium quiet, firefox nobar, firefox quiet, chromium none, firefox none
#   r3  firefox quiet, firefox0 quiet, firefox nobar, firefox0 none, firefox none
# Over the series default Firefox 3 runs an arm, frame_rate 0 2 an arm (none, quiet), Chromium 1 an arm (none, quiet;
# a check: Blink's scrollbars do not flash). 30 warm-up kills, 80 sends with a kill before each, 30 s at rest each.
# `balanced` (checked, never changed; put back by the trap if anything changed it), own port 5514, no recorder.
# Hyprland's idle CPU on ws 9 before every block (STOP over 3 %) and after; STOP on battery. Starts only when GO-M58
# exists and MEASURING does not; MEASURING exists from the first block to the end (the trap removes it).
# Run it from the trial/100s worktree.
#   DRY=1: the plan and the time, nothing run.
#   SMOKE=1: one block m58-smoke (SMOKE_BLOCK renames it), default Firefox none and quiet (SMOKE_RUNS), N (10) sends,
#   IDLE (5) s; no GO-M58 needed.
# Reduce: node notes/research/latency/reduce-m58.mjs m58-r1 m58-r2 m58-r3
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s100
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m58.log
declare -A RUNS_OF=(
  [r1]="firefox:none firefox0:none firefox:quiet firefox0:quiet firefox:nobar"
  [r2]="chromium:quiet firefox:nobar firefox:quiet chromium:none firefox:none"
  [r3]="firefox:quiet firefox0:quiet firefox:nobar firefox0:none firefox:none"
)
BLOCKS=(r1 r2 r3)
# CAND=hide: the candidate arm is st-bar:hide in place of quiet (same blocks, same time; the M58 smoke found that quiet
# keeps the overlay scrollbar's bursts and hide does not).
if [ -n "$CAND" ]; then
  case $CAND in quiet|hide) ;; *) echo "CAND is quiet or hide" >&2; exit 1;; esac
  for b in "${BLOCKS[@]}"; do RUNS_OF[$b]=${RUNS_OF[$b]//:quiet/:$CAND}; done
fi
if [ -n "$SMOKE" ]; then
  BLOCKS=(${SMOKE_BLOCK:-smoke}); RUNS_OF[${SMOKE_BLOCK:-smoke}]=${SMOKE_RUNS:-"firefox:none firefox:quiet"}; LOG=$S/m58-${SMOKE_BLOCK:-smoke}.log
  export N=${N:-10} IDLE=${IDLE:-5}
fi
if [ -n "$DRY" ]; then
  t=0
  for b in "${BLOCKS[@]}"; do
    out=$(env DRY=1 S93=$S BLOCK_NAME=m58-$b RUNS="${RUNS_OF[$b]}" notes/research/latency/series-100-m58.sh) || exit 1
    echo "$out"
    t=$((t + $(echo "$out" | head -1 | sed -E 's/.*about ([0-9]+) min.*/\1/') + 1))
  done
  echo "M58: ${#BLOCKS[@]} blocks, about $t min with the idle checks (Hyprland 12 s before and after each block)"
  exit 0
fi
[ -f "$S/dist-s100/index.html" ] && [ -s "$S/dist-s100.commit" ] || { echo "ABORT: no $S/dist-s100 or its .commit" >&2; exit 1; }
grep -q '^trial/100s ' "$S/dist-s100.commit" || { echo "ABORT: dist-s100.commit does not name trial/100s" >&2; exit 1; }
[ -n "$SMOKE" ] || [ -e "$S/GO-M58" ] || { echo "ABORT: no $S/GO-M58" >&2; exit 1; }
[ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
# The lock, taken atomically: never two measurements at once.
( set -o noclobber; echo "M58${SMOKE:+ smoke} $(date -Is) pid $$" > "$S/MEASURING" ) 2>/dev/null || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
trap 'rm -f "$S/MEASURING"; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
block() { # block <name> <runs>
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(powerprofilesctl get)" = balanced ] || { echo "STOP: profile $(powerprofilesctl get) before $1" | tee -a "$LOG"; exit 1; }
  local h; h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $1: $h" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1  $(state)  $h" | tee -a "$LOG"
  env S93=$S BLOCK_NAME=$1 RUNS="$2" NOTE="M58${SMOKE:+ smoke}" notes/research/latency/series-100-m58.sh > "$S/$1.log" 2>&1 || { echo "ABORT: $1 failed" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $1 ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)" | tee -a "$LOG"
}
echo "# $(date -Is) M58${SMOKE:+ smoke} start  $(state)  $(cat "$S/dist-s100.commit")" | tee -a "$LOG"
for b in "${BLOCKS[@]}"; do block "m58-$b" "${RUNS_OF[$b]}"; done
echo "# $(date -Is) M58${SMOKE:+ smoke} end  $(state)" | tee -a "$LOG"
red=$S/m58-reduced.txt; [ -z "$SMOKE" ] || red=$S/m58-${SMOKE_BLOCK:-smoke}-reduced.txt
node notes/research/latency/reduce-m58.mjs $(printf 'm58-%s ' "${BLOCKS[@]}") > "$red" 2>&1
