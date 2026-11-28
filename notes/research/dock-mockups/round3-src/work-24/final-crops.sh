#!/bin/sh
# ./work-24/final-crops.sh   (run in round3-src/, after final.sh): zoomed crops of 31's band (and 32's braid)
k() { node work-base/crop.mjs "work-24/final.html?v=$1&$2" work-24 "$3" $4 $5 $6 $7 $8 $9 >/dev/null; }
for sc in 1 2; do z=$((8 / sc))
  k 31 "layout=all" crop-31-side-left@$sc 320 400 80 50 $sc $z & k 31 "layout=all" crop-31-side-right@$sc 1070 400 80 50 $sc $z &
  k 31 "layout=all" crop-31-side-top@$sc 700 94 80 50 $sc $z & k 31 "layout=all" crop-31-side-bottom@$sc 700 730 80 50 $sc $z & wait
  k 31 "layout=all" crop-31-corner-tl@$sc 320 90 80 50 $sc $z & k 31 "layout=all" crop-31-corner-tr@$sc 1065 90 80 50 $sc $z &
  k 31 "layout=all" crop-31-corner-bl@$sc 320 725 80 50 $sc $z & k 31 "layout=all" crop-31-corner-br@$sc 1065 700 80 50 $sc $z & wait
  k 31 "" crop-31-screen-top@$sc 1065 0 80 50 $sc $z & k 31 "" crop-31-screen-bottom@$sc 1065 850 80 50 $sc $z &
  k 31 "layout=all" crop-31-screen-right@$sc 1520 705 80 60 $sc $z & k 31 "layout=all" crop-31-floating@$sc 1040 260 80 50 $sc $z & wait
  k 31 "layout=all&tint=red" crop-31-red-corner-tl@$sc 320 90 80 50 $sc $z & k 31 "layout=all&tint=blue" crop-31-blue-corner-br@$sc 1065 700 80 50 $sc $z &
  k 31 "grips=on" crop-31-grip@$sc 1065 480 80 50 $sc $z & k 32 "layout=all&tint=red" crop-32-corner-br@$sc 1065 700 80 50 $sc $z & wait
done
