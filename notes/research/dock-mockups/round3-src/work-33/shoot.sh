#!/bin/sh
# work-33/shoot.sh : regenerate (work-21/gen.mjs writes 21-23 and 33), build a page with 22 and 33, shoot 33's states and crops (run in round3-src/)
W=work-33
node work-21/gen.mjs && node build.mjs $W/page.html 22 33 || exit 1
s() { node shot.mjs "$W/page.html?v=33$1" $W "$2" $3 $4 >/dev/null || echo "FAILED $2"; }
c() { node work-base/crop.mjs "$W/page.html?v=$1$2" $W "$3" $4 $5 $6 $7 $8 $9 >/dev/null || echo "FAILED crop $3"; }
s "" default & s "&layout=all" all & s "&behind=weather" themed-weather & s "&bg=glass" glass-black &
wait
s "&bg=glass&behind=weather" glass-weather & s "&bg=clear" clear-black & s "&bg=clear&behind=weather" clear-weather & s "&tint=grey" default-grey &
wait
s "&tint=grey&layout=all" all-grey & s "&tint=red&layout=all" all-red & s "&tint=blue" default-blue & s "&tint=green&layout=all" all-green &
wait
s "&border=off" border-off & s "&border=off&layout=all" all-border-off & s "&grips=on" grips & s "&grips=on&layout=all" all-grips &
wait
s "&layout=all&bg=clear&behind=weather" all-clear-weather & s "&layout=all&bg=glass&behind=weather" all-glass-weather &
wait
# Plain, crops: the edge line; a heading with its separator; beside the floating pane. Scale 1 (6x) and 2 (3x). 22 for the "before".
for sc in 1 2; do z=$((6 / sc))
  c 33 "" z-edge@$sc 1080 380 120 60 $sc $z & c 33 "" z-heading@$sc 1090 505 400 50 $sc $z & c 33 "" z-float@$sc 880 45 420 175 $sc $((z * 2 / 3)) & c 22 "" z-float-22@$sc 880 45 420 175 $sc $((z * 2 / 3)) &
  wait
  c 33 "&layout=all" z-corner@$sc 330 95 140 70 $sc $z & c 33 "&tint=grey" z-float-grey@$sc 880 45 420 175 $sc $((z * 2 / 3)) & c 22 "" z-heading-22@$sc 1090 505 400 50 $sc $z &
  wait
done
ls $W | wc -l
