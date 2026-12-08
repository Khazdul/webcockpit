#!/bin/bash
# usage: headed.sh <label> <cmd...>   runs cmd under the MEASURING lock with workspace 8 shown; moves new browser windows there
L=~/.cache/webcockpit-latency/s101/MEASURING
while [ -e $L ] && ! grep -q '^goal1' $L; do sleep 60; done
echo "goal1 $1 $(date -Is) pid $$" > $L
back() { rm -f $L; hyprctl dispatch 'hl.dsp.focus({ workspace = 1 })' >/dev/null; }
trap back EXIT
shift
echo "bat=$(cat /sys/class/power_supply/BAT*/status) prof=$(powerprofilesctl get) $(loginctl show-session $(loginctl | awk '/seat0/{print $1; exit}') -p LockedHint)"
before=$(hyprctl clients -j | python3 -c "import json,sys; print(' '.join(c['address'] for c in json.load(sys.stdin)))")
hyprctl dispatch 'hl.dsp.focus({ workspace = 8 })' >/dev/null
"$@" &
P=$!
( for i in $(seq 1 60); do sleep 0.5; for a in $(hyprctl clients -j | python3 -c "import json,sys; print(' '.join(c['address'] for c in json.load(sys.stdin)))"); do case " $before " in *" $a "*) ;; *) hyprctl dispatch "hl.dsp.window.move({ workspace = 8, window = \"address:$a\", follow = false })" >/dev/null; before="$before $a";; esac; done; done ) &
M=$!
wait $P; R=$?
kill $M 2>/dev/null
exit $R
