#!/bin/sh
# sh work-NN/shoot.sh NN [scale]   (run in round2-src/): every state of the brief
N=$1; S=${2:-1}; SUF=""; [ "$S" = 2 ] && SUF="@2"
P="work-$N/page.html?v=$N"
s() { node shot.mjs "$P$1" work-$N "$2$SUF" --scale $S >/dev/null || echo "FAILED $2"; }
s "" default &
s "&layout=all" all &
s "&bg=glass" glass-black &
s "&bg=glass&behind=weather" glass-weather &
wait
s "&bg=clear" clear-black &
s "&bg=clear&behind=weather" clear-weather &
s "&behind=weather" themed-weather &
s "&layout=all&behind=weather&bg=glass" all-glass-weather &
wait
s "&layout=all&behind=weather&bg=clear" all-clear-weather &
s "&layout=all&tint=red" all-red &
s "&layout=all&tint=blue" all-blue &
s "&tint=red" red &
wait
s "&tint=blue" blue &
s "&tint=green&layout=all" all-green &
s "&border=off" border-off &
s "&border=off&layout=all" all-border-off &
wait
s "&grips=on" grips &
s "&grips=on&layout=all&tint=red" all-red-grips &
s "&border=off&bg=clear&behind=weather" clear-weather-border-off &
wait
echo done
