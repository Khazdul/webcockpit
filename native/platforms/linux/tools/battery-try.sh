#!/bin/bash
# battery.py in a compositor of its own, on mains: tries the script where nobody sees it, on a screen as large as the owner's.
# battery-try.sh [battery.py's words]; else --short. OUT=folder: a picture every three seconds. The watts say nothing.
cd "$(dirname "$0")/../../.." || exit 1
tools/measure.sh wait
SECS=1; . platforms/linux/tools/nested.sh
export HYPRLAND_INSTANCE_SIGNATURE="$n" # never the player's
hyprctl -i "$n" eval 'hl.monitor({ output = "one", mode = "3456x2160@60", position = "auto", scale = 2 })' > /dev/null
hyprctl -i "$n" output create headless one > /dev/null; sleep 0.5
for o in $(hyprctl -i "$n" monitors -j | jq -r '.[].name'); do [ "$o" = one ] || hyprctl -i "$n" output remove "$o" > /dev/null; done; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ monitor = "one" })' > /dev/null
[ -n "$OUT" ] && { mkdir -p "$OUT"; while sleep 3; do timeout 5 grim -s 0.5 "$OUT/$(date +%H%M%S).png"; done & shots=$!; }
[ $# -gt 0 ] || set -- --short
python3 platforms/linux/tools/battery.py --mains "$@"
[ -n "$shots" ] && kill $shots
