#!/bin/sh
# shoot.sh NN : build and shoot every state the brief lists (run in round2-src/)
N=$1; W=work-$N; P="$W/page.html?v=$N"
node build.mjs $W/page.html $N || exit 1
s() { node shot.mjs "$P$1" $W "$2" $3 $4 >/dev/null || echo "FAILED $2"; }
s "" default &
s "&layout=all" all &
s "&bg=themed&behind=weather" themed-weather &
s "&bg=glass" glass-black &
wait
s "&bg=glass&behind=weather" glass-weather &
s "&bg=clear" clear-black &
s "&bg=clear&behind=weather" clear-weather &
s "&tint=red&layout=all" all-red &
wait
s "&tint=blue&layout=all" all-blue &
s "&tint=green" default-green &
s "&tint=grey&layout=all" all-grey &
s "&border=off" border-off &
wait
s "&border=off&layout=all&tint=blue" all-border-off-blue &
s "&grips=on" grips &
s "&grips=on&layout=all&tint=red" all-red-grips &
s "&layout=all&bg=glass&behind=weather&tint=purple" all-glass-weather-purple &
wait
s "&layout=all&bg=clear&behind=weather" all-clear-weather &
s "&layout=all&bg=clear" all-clear-black &
s "&layout=all" all@2 --scale 2 &
s "&tint=orange&border=off&layout=all" all-border-off-orange &
wait
ls $W/*.png | wc -l
