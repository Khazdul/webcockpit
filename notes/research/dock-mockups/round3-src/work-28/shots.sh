#!/bin/sh
# sh work-13/shots.sh NN [set]   — builds the page for one variant and shoots its states.
# Run in round2-src/. Sets: base (default), tints, states, x2.
V=$1; SET=${2:-base}; D=work-$V; P="$D/page.html?v=$V"
node build.mjs $D/page.html $V || exit 1
s() { node shot.mjs "$P$1" $D "$2" $3 $4 >/dev/null || echo "FAILED $2"; }
case $SET in
base)
  s "" default & s "&layout=all" all & wait ;;
tints)
  s "&tint=red" default-red & s "&layout=all&tint=red" all-red & s "&layout=all&tint=blue" all-blue & s "&tint=blue" default-blue & wait
  s "&tint=orange" default-orange & s "&layout=all&tint=green" all-green & s "&layout=all&tint=grey" all-grey & s "&tint=purple" default-purple & wait ;;
states)
  s "&bg=glass" glass-black & s "&bg=glass&behind=weather" glass-weather & s "&bg=clear" clear-black & s "&bg=clear&behind=weather" clear-weather & wait
  s "&behind=weather" themed-weather & s "&layout=all&behind=weather&bg=glass&tint=blue" all-glass-weather-blue & s "&layout=all&behind=weather&bg=clear" all-clear-weather & s "&layout=all&behind=weather" all-themed-weather & wait
  s "&border=off" border-off & s "&layout=all&border=off" all-border-off & s "&layout=all&border=off&tint=red" all-border-off-red & s "&border=off&bg=clear&behind=weather" border-off-clear-weather & wait
  s "&grips=on" grips & s "&layout=all&grips=on&tint=red" all-grips-red & s "&grips=on&bg=clear&behind=weather" grips-clear-weather & s "&border=off&grips=on" border-off-grips & wait ;;
x2)
  s "" default@2 --scale 2 & s "&layout=all" all@2 --scale 2 & s "&layout=all&tint=red" all-red@2 --scale 2 & s "&bg=clear&behind=weather&tint=blue" clear-weather-blue@2 --scale 2 & wait ;;
esac
echo done $V $SET
