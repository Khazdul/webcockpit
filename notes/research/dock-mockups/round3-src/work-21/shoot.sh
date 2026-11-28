#!/bin/sh
# work-21/shoot.sh : regenerate 21-23, build one page with the three, shoot the states and the heading crops (run in round3-src/)
W=work-21
node $W/gen.mjs && node build.mjs $W/page.html 21 22 23 || exit 1
s() { node shot.mjs "$W/page.html?v=$1$2" $W "$1-$3" $4 $5 >/dev/null || echo "FAILED $1 $3"; }
c() { node work-base/crop.mjs "$W/page.html?v=$1$2" $W "z$1-$3" $4 $5 $6 $7 $8 $9 >/dev/null || echo "FAILED crop $1 $3"; }
for v in 21 22 23; do
  s $v "" default & s $v "&layout=all" all & s $v "&bg=clear&behind=weather" clear-weather & s $v "&bg=glass&behind=weather" glass-weather &
  wait
  s $v "&border=off" border-off & s $v "&tint=blue&layout=all" all-blue & s $v "&grips=on" grips & s $v "&border=off&layout=all&tint=orange" all-border-off-orange &
  wait
  # heading starts: Character, Spells/Group (default layout), Map search (all docks); scale 1 at 6x and scale 2 at 3x
  for sc in 1 2; do z=$((6 / sc))
    c $v "" character@$sc 1090 0 260 40 $sc $z & c $v "" lanes@$sc 1090 515 400 44 $sc $z & c $v "&layout=all" mapsearch@$sc 1100 745 300 44 $sc $z & c $v "&layout=all" left@$sc 0 600 400 44 $sc $z &
    wait
  done
done
v=21
s $v "&bg=themed&behind=weather" themed-weather & s $v "&bg=glass" glass-black & s $v "&bg=clear" clear-black & s $v "&tint=red&layout=all" all-red &
wait
s $v "&tint=grey&layout=all" all-grey & s $v "&tint=green" default-green & s $v "&border=off&layout=all&tint=blue" all-border-off-blue & s $v "&grips=on&layout=all&tint=red" all-red-grips &
wait
s $v "&layout=all&bg=glass&behind=weather&tint=purple" all-glass-weather-purple & s $v "&layout=all&bg=clear&behind=weather" all-clear-weather & s $v "&layout=all&bg=clear" all-clear-black & s $v "&layout=all" all@2 --scale 2 &
s $v "&tint=grey" default-grey & s $v "&tint=orange" default-orange &
wait
for sc in 1 2; do magick $W/z21-character@$sc.png $W/z22-character@$sc.png $W/z23-character@$sc.png $W/z21-lanes@$sc.png $W/z22-lanes@$sc.png $W/z23-lanes@$sc.png $W/z21-mapsearch@$sc.png $W/z22-mapsearch@$sc.png $W/z23-mapsearch@$sc.png $W/z21-left@$sc.png $W/z22-left@$sc.png $W/z23-left@$sc.png -background '#666' -splice 0x4 -append $W/zz-headings@$sc.png; done
ls $W | wc -l
