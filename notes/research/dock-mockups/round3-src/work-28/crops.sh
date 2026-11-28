#!/bin/sh
# sh work-28/crops.sh — zoomed crops (scale 1 and 2) of the band on Plain, a corner and the heading starts. Run in round3-src/.
P="work-28/page.html?v=28"; C="node work-base/crop.mjs"
for s in 1 2; do
  $C "$P" work-28 crop-band-right-dock@$s 1070 380 70 50 $s 8 &
  $C "$P&layout=all" work-28 crop-band-left-dock@$s 325 300 70 50 $s 8 &
  $C "$P&layout=all" work-28 crop-band-top-dock@$s 600 95 70 50 $s 8 &
  $C "$P&layout=all" work-28 crop-band-bottom-dock@$s 600 730 70 50 $s 8 &
  wait
  $C "$P&layout=all" work-28 crop-corner-tl@$s 325 95 70 50 $s 8 &
  $C "$P&layout=all" work-28 crop-corner-br@$s 1075 690 70 50 $s 8 &
  $C "$P" work-28 crop-head-spells@$s 1095 515 150 40 $s 6 &
  $C "$P" work-28 crop-head-group@$s 1320 515 150 40 $s 6 &
  wait
done
