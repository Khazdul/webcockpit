#!/bin/sh
# usage: shoot.sh NN  — builds and shoots every state of the brief
cd "$(dirname "$0")/.." || exit 1
N=$1; W=work-$N; P="$W/page.html?v=$N"
node build.mjs $W/page.html $N >/dev/null || exit 1
s() { node shot.mjs "$P$1" $W "$2" >/dev/null & }
s "" default
s "&layout=all" all
s "&tint=red" tint-red
s "&tint=blue&layout=all" tint-blue-all
s "&tint=green&behind=weather" tint-green-weather
s "&border=off" border-off
s "&border=off&layout=all&tint=orange" border-off-all-orange
s "&clear=on" clear-black
wait
s "&clear=on&behind=weather" clear-weather
s "&clear=on&behind=weather&layout=all" clear-weather-all
s "&behind=weather" glass-weather
s "&behind=weather&layout=all" glass-weather-all
s "&accent=on" accent
s "&accent=on&layout=all&grips=on" accent-all-grips
s "&grips=on" grips
s "&tint=purple&layout=all&accent=on" tint-purple-all-accent
wait
node shot.mjs "$P&layout=all" $W all@2 --scale 2 >/dev/null
node shot.mjs "$P&grips=on" $W grips@2 --scale 2 >/dev/null
ls $W/*.png | wc -l
