#!/bin/bash
# M42 (stage 98, goal 1): the loaded clients against their bare rows and Firefox instant paint. NOT RUN YET.
#   notes/research/latency/run-m42.sh                 performance only: p r1 (shuffled), p r2 (r1 backwards)
#   PROFILES="p b" notes/research/latency/run-m42.sh  and balanced: p r1, b r1, b r2, p r2 (ABBA by profile too)
#   DRY=1 ...                                         prints the blocks' plans and times, touches nothing
# Each block (series-98-m42.sh) runs every state once: 6 clients x 2 scenes, 80 sends a run, so two runs a state.
# Around each block: BAT*/status, LockedHint, the profile and Hyprland's idle CPU (its /proc stat over 10 s, the
# machine at rest; normal about 1 %), and /home/ole/MUME checked unchanged (git status without optional locks,
# and nothing newer than the block's start stamp). The profile goes back to balanced at the end and on any failure.
# Dumps ~/.cache/webcockpit-latency/s98/m42-*; numbers: node notes/research/latency/m42-numbers.mjs.
cd /home/ole/proj/webcockpit || exit 1
S=$HOME/.cache/webcockpit-latency/s98
mkdir -p "$S"
LOG=$S/m42-run.log
restore() { [ -n "$DRY" ] && return; powerprofilesctl set balanced; echo "# $(date +%T) profile restored: $(powerprofilesctl get)" >> "$LOG"; }
trap restore EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
hypr_idle() { # Hyprland's CPU over 10 s, % of one core
  local p a b; p=$(pgrep -x Hyprland | head -1); [ -n "$p" ] || { echo "no-Hyprland"; return; }
  a=$(awk '{print $14 + $15}' "/proc/$p/stat"); sleep 10; b=$(awk '{print $14 + $15}' "/proc/$p/stat")
  awk -v a="$a" -v b="$b" -v hz="$(getconf CLK_TCK)" 'BEGIN { printf "%.1f%%", (b - a) / hz / 10 * 100 }'
}
machine() { echo "bat=$(cat /sys/class/power_supply/BAT*/status 2>/dev/null | paste -sd, -) locked=$(loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value) profile=$(powerprofilesctl get) hyprland-idle=$(hypr_idle)"; }
mume_check() { # <stamp>: /home/ole/MUME unchanged since the stamp
  local dirty newer
  dirty=$(git --no-optional-locks -C /home/ole/MUME status --porcelain 2>&1 | wc -l)
  newer=$(find /home/ole/MUME -newer "$1" -not -path '/home/ole/MUME/.git*' 2>/dev/null | head -3 | paste -sd, -)
  echo "mume: porcelain $dirty lines, newer: ${newer:-none}"
}
case "${PROFILES:-p}" in
  p) ORDERING="p 1 shuffle|p 2 reverse";;
  "p b") ORDERING="p 1 shuffle|b 1 shuffle|b 2 reverse|p 2 reverse";;
  *) echo "PROFILES is p or \"p b\"" >&2; exit 1;;
esac
IFS='|' read -r -a BLOCKS <<< "$ORDERING"
for blk in "${BLOCKS[@]}"; do set -- $blk; p=$1 r=$2 o=$3
  prof=$([ "$p" = p ] && echo performance || echo balanced)
  name=m42-$p-r$r
  if [ -n "$DRY" ]; then env DRY=1 S93=$S BLOCK_NAME=$name PROFILE=$prof ROUND=$r ORDER=shuffle NOTE=M42 notes/research/latency/series-98-m42.sh | head -3; continue; fi
  [ -e "$S/m42-stop" ] && { echo "# $(date +%T) stopped before $name (m42-stop)" >> "$LOG"; break; }
  stamp=$S/.m42-stamp-$name; touch "$stamp"
  echo "# $(date +%T) block $name ($prof, $o) before: $(machine)" >> "$LOG"
  env S93=$S BLOCK_NAME=$name PROFILE=$prof ROUND=$r ORDER=$o NOTE="M42" notes/research/latency/series-98-m42.sh > "$S/$name.log" 2>&1
  echo "# $(date +%T) block $name exit $? after: $(machine) $(mume_check "$stamp")" >> "$LOG"
done
