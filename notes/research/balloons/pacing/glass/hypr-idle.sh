#!/bin/bash
# Stage 98 (goal 3): Hyprland's health. Its CPU over a window (default 10 s) from /proc/<pid>/stat (utime + stime;
# pid by `pidof Hyprland`), printed as % of one core. Normal on this machine: 0–1.4 % on the empty workspace 9, about 1–1.6 % with the owner's terminal shown.
# Exit 1 when above the limit (default 3 %), 2 when Hyprland is not found or there is more than one.
#   hypr-idle.sh [seconds = 10] [limit % = 3]
#   HYPR_IDLE_WS=9 hypr-idle.sh      measures with that (empty) workspace shown, the one before put back after
# Output, one line: `hypr-idle <date> <pct> % of a core over <s> s (pid <pid>, limit <l> %, ws <ws>) OK|HIGH`.
# It only reads; the cure for a high value is in README.md and is never run by a script.
SECS=${1:-10} LIMIT=${2:-3}
pids=$(pidof Hyprland)
set -- $pids
[ $# -eq 1 ] || { echo "hypr-idle $(date +%T) no single Hyprland (pids: ${pids:-none})"; exit 2; }
pid=$1
ticks() { awk '{ sub(/^.*\) /, ""); print $12 + $13 }' "/proc/$pid/stat"; }   # fields 14, 15 after the comm
ws_before=
if [ -n "$HYPR_IDLE_WS" ]; then
  ws_before=$(hyprctl activeworkspace | head -1 | cut -d' ' -f2)
  hyprctl dispatch "hl.dsp.focus({ workspace = $HYPR_IDLE_WS })" >/dev/null
  sleep 2
fi
hz=$(getconf CLK_TCK)
t0=$(ticks); s0=$(date +%s.%N)
sleep "$SECS"
t1=$(ticks); s1=$(date +%s.%N)
[ -z "$ws_before" ] || hyprctl dispatch "hl.dsp.focus({ workspace = $ws_before })" >/dev/null
pct=$(awk -v a="$t0" -v b="$t1" -v hz="$hz" -v s0="$s0" -v s1="$s1" 'BEGIN { printf "%.2f", 100 * (b - a) / hz / (s1 - s0) }')
ok=$(awk -v p="$pct" -v l="$LIMIT" 'BEGIN { print (p > l) ? "HIGH" : "OK" }')
echo "hypr-idle $(date +%T) $pct % of a core over $SECS s (pid $pid, limit $LIMIT %, ws ${HYPR_IDLE_WS:-as is}) $ok"
[ "$ok" = OK ]
