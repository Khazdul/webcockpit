#!/bin/bash
# M54 (stage 99, goal 6): powwow beside tt++ and Firefox instant paint, bare and loaded. NOT RUN YET.
#   notes/research/latency/run-m54.sh             performance and balanced, ABBA: p r1 (shuffled), b r1 (shuffled),
#                                                 b r2 (b r1 backwards), p r2 (p r1 backwards)
#   PROFILES=p notes/research/latency/run-m54.sh  performance only: p r1, p r2
#   DRY=1 ...                                     prints the blocks' plans and times, touches nothing
# Each block (series-99-m54.sh) runs every state once: 4 rows x 2 scenes (u, c), 80 sends a run, so two runs a state.
# Before the first block: the prediction file $S/notes-m54.txt must exist (the method), no other series may run (the
# lock $S/MEASURING: this runner makes it and takes it away at the end), and the machine must be on mains.
# Around each block: BAT*/status, LockedHint, the profile and Hyprland's idle CPU (hypr-idle.sh, 10 s on the empty
# workspace 9). Hyprland's idle over 3 %, or 1.5 points over the first block's, stops the series before the next
# block (the stage rules). The profile goes back to balanced at the end and on any failure (trap).
# Dumps ~/.cache/webcockpit-latency/s99/m54-*; numbers: node notes/research/latency/m54-numbers.mjs.
cd "$(dirname "$0")/../../.." || exit 1
S=$HOME/.cache/webcockpit-latency/s99
HYPR=$PWD/notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m54-run.log
mkdir -p "$S"
case "${PROFILES:-p b}" in
  p) ORDERING="p 1 shuffle|p 2 reverse";;
  "p b") ORDERING="p 1 shuffle|b 1 shuffle|b 2 reverse|p 2 reverse";;
  *) echo "PROFILES is p or \"p b\"" >&2; exit 1;;
esac
IFS='|' read -r -a BLOCKS <<< "$ORDERING"
if [ -n "$DRY" ]; then
  for blk in "${BLOCKS[@]}"; do set -- $blk
    env DRY=1 S93=$S BLOCK_NAME=m54-$1-r$2 PROFILE=$([ "$1" = p ] && echo performance || echo balanced) ROUND=$2 ORDER=shuffle NOTE=M54 notes/research/latency/series-99-m54.sh | head -1
  done
  exit 0
fi
[ -s "$S/notes-m54.txt" ] || { echo "ABORT: write the prediction $S/notes-m54.txt first (the method)" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: another series runs ($(cat "$S/MEASURING"))" >&2; exit 1; }
case "$(cat /sys/class/power_supply/BAT*/status 2>/dev/null)" in *Discharging*) echo "ABORT: on battery" >&2; exit 1;; esac
echo "m54 $(date -Iseconds)" > "$S/MEASURING"
restore() { powerprofilesctl set balanced; echo "# $(date +%T) profile restored: $(powerprofilesctl get)" >> "$LOG"; rm -f "$S/MEASURING"; }
trap restore EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
IDLE=
# machine: sets IDLE (Hyprland's idle %, the shell's own variable: never call it in $(...)) and MACHINE (the state line).
machine() { IDLE=$(HYPR_IDLE_WS=9 "$HYPR" 10 3 | awk '{print $3}'); MACHINE="bat=$(cat /sys/class/power_supply/BAT*/status 2>/dev/null | paste -sd, -) locked=$(locked) profile=$(powerprofilesctl get) epp=$(cat /sys/devices/system/cpu/cpu0/cpufreq/energy_performance_preference 2>/dev/null) hyprland-idle=${IDLE:-?}%"; }
FIRST_IDLE=
for blk in "${BLOCKS[@]}"; do set -- $blk; p=$1 r=$2 o=$3
  prof=$([ "$p" = p ] && echo performance || echo balanced)
  name=m54-$p-r$r
  [ -e "$S/m54-stop" ] && { echo "# $(date +%T) stopped before $name (m54-stop: $(cat "$S/m54-stop"))" >> "$LOG"; break; }
  machine; echo "# $(date +%T) block $name ($prof, $o) before: $MACHINE" >> "$LOG"
  FIRST_IDLE=${FIRST_IDLE:-$IDLE}
  if awk -v i="$IDLE" -v f="$FIRST_IDLE" 'BEGIN { exit !(i == "" || i > 3 || i > f + 1.5) }'; then
    echo "Hyprland idle ${IDLE:-?} % before $name (first block ${FIRST_IDLE:-?} %): STOP" | tee "$S/m54-stop" >> "$LOG"; break
  fi
  env S93=$S BLOCK_NAME=$name PROFILE=$prof ROUND=$r ORDER=$o NOTE="M54" notes/research/latency/series-99-m54.sh > "$S/$name.log" 2>&1
  rc=$?; machine; echo "# $(date +%T) block $name exit $rc after: $MACHINE" >> "$LOG"
  if awk -v i="$IDLE" -v f="$FIRST_IDLE" 'BEGIN { exit !(i == "" || i > 3 || i > f + 1.5) }'; then
    echo "Hyprland idle ${IDLE:-?} % after $name (first block ${FIRST_IDLE:-?} %): STOP" | tee "$S/m54-stop" >> "$LOG"; break
  fi
done
