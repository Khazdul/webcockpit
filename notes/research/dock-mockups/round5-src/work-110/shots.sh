#!/bin/sh
# sh work-110/shots.sh NNN   (in round5-src/): build and take the brief's shots into work-NNN/, then the hover diff
set -e
N=$1; W=work-$N
mkdir -p $W
node build.mjs $W/page.html $N >/dev/null
node shot.mjs "$W/page.html?v=$N&bg=glass&behind=weather&hover=on" $W glass-hover >/dev/null &
node shot.mjs "$W/page.html?v=$N&bg=themed&hover=on" $W themed-hover >/dev/null &
node shot.mjs "$W/page.html?v=$N&bg=glass&behind=weather&layout=all&tint=red" $W all-red >/dev/null &
node shot.mjs "$W/page.html?v=$N&bg=clear&behind=weather&hover=on" $W clear-hover >/dev/null &
node shot.mjs "$W/page.html?v=$N&bg=themed&layout=all&tint=blue&hover=on&grips=on" $W all-blue-grips >/dev/null &
wait
node work-50/crop.mjs "$W/page.html?v=$N&bg=glass&behind=weather&hover=on" $W/z-glass-heads.png 1095 180 505 60 3 &
node work-50/crop.mjs "$W/page.html?v=$N&bg=themed&hover=on" $W/z-themed-heads.png 1095 510 505 210 2 &
node work-50/crop.mjs "$W/page.html?v=$N&bg=clear&behind=weather&hover=on" $W/z-clear-heads.png 1095 180 505 60 3 &
wait
for q in "bg=glass&behind=weather" "bg=themed" "bg=clear&behind=weather" "bg=glass&behind=weather&tint=red"; do node work-110/hoverdiff.mjs $W/page.html $N "$q"; done
echo done $N
