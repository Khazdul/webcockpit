#!/bin/bash
# What a map in 3D costs that is only looked at, and that it costs nothing when nobody sees it: map-rest.sh, in a
# compositor of its own. Percent of a processor for the whole app: seen, on another workspace, back, with the pane off.
cd "$(dirname "$0")/../../.." || exit 1
SECS=90; . platforms/linux/tools/nested.sh
export HYPRLAND_INSTANCE_SIGNATURE="$n" # never the player's
# (A screen of its own: in the inner window, which nobody sees, nothing is ever on the screen.)
hyprctl -i "$n" output create headless one > /dev/null; sleep 0.3
hyprctl -i "$n" monitors -j | python3 -c "
import json,sys
for m in json.load(sys.stdin):
    if m['name']!='one': print(m['name'])" | while read -r o; do hyprctl -i "$n" output remove "$o" > /dev/null; done; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ monitor = "one" })' > /dev/null
home=$(hyprctl -i "$n" activeworkspace -j | python3 -c "import json,sys; print(json.load(sys.stdin)['id'])")
mume=$((port + 1)); mkdir -p "$t/app"
[ -n "$LAB" ] || LAB='{"map":{"style":"land"}}'
echo "$LAB" > "$t/app/lab.json"
node tools/lab-mume.ts $mume 90 > "$t/mume.log" & lab=$!
trap 'kill $app $srv $lab 2>/dev/null; kill $inner; rm -rf "$t"' EXIT
for _ in $(seq 100); do grep -q rooms "$t/mume.log" && break; sleep 0.1; done
"$bin" --enter --tcp 127.0.0.1:$mume --dir "$t/app" > "$t/app.log" 2>&1 & app=$!
work() { awk '{print $14 + $15}' /proc/$app/stat; }
share() { local a b; sleep "${2:-3}"; a=$(work); sleep 5; b=$(work); now=$(((b - a) / 5)); echo "$now % $1"; }
less() { [ "$now" -le 1 ] && echo "ok   $1" || { echo "FAIL $1: $now %"; bad=1; }; }
bad=0; sleep 2.5; to focus mumecockpit; say Gittan; say pw 2
share "seen" 12; seen=$now; [ "$seen" -ge 3 ] && echo "ok   seen: it lives" || { echo "FAIL seen: it does not live, the rest says nothing"; bad=1; }
[ -n "$OUT" ] && timeout 5 grim "$OUT"
hyprctl -i "$n" dispatch 'hl.dsp.focus({ workspace = "5" })' > /dev/null
share "on another workspace"; less "nobody sees it: nothing is drawn"
hyprctl -i "$n" dispatch 'hl.dsp.focus({ workspace = "'"$home"'" })' > /dev/null
share "back"; [ "$now" -ge $((seen / 2)) ] && echo "ok   it lives again" || { echo "FAIL it lives again: $now %"; bad=1; }
to focus mumecockpit; say '#panes map off'
share "without its pane"; less "no pane: nothing is drawn"
grep -i "panic\|error" "$t/app.log" | head -5
exit $bad
