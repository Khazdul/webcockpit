#!/bin/sh
# ./work-24/crops.sh   (run in round3-src/, after shoot.sh has built work-24/page.html): the zoomed crops
k() { node work-base/crop.mjs "work-24/page.html?v=$1&$2" work-24 "$3" $4 $5 $6 $7 $8 $9 >/dev/null; }
for v in 25 27; do
  k $v "layout=all&tint=red" crop-$v-contour@1 350 150 110 80 1 8 & k $v "layout=all&tint=red" crop-$v-contour@2 350 150 110 80 2 4 &
  k $v "layout=all&tint=red" crop-$v-corner-br@1 1080 660 110 100 1 8 & k $v "layout=all&tint=red" crop-$v-corner-br@2 1080 660 110 100 2 4 & wait
done
k 25 "tint=red" crop-25-divider@1 1100 500 300 60 1 4 & k 25 "tint=red" crop-25-divider@2 1100 500 300 60 2 2 &
k 25 "" crop-25-heads@1 1100 510 400 50 1 4 & k 25 "" crop-25-heads@2 1100 510 400 50 2 2 & wait
k 25 "behind=weather" crop-25-weather-contour@1 1070 180 110 80 1 8 & k 25 "bg=clear&behind=weather" crop-25-clear-contour@1 1070 180 110 80 1 8 &
k 25 "layout=all&tint=red" crop-25-corner-tl@1 330 100 110 80 1 8 & k 25 "bg=glass&behind=weather" crop-25-glass-contour@1 1070 180 110 80 1 8 & wait
