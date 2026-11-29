#!/bin/sh
# usage: sh work-90/run.sh NN   (from round5-src/)
N=$1; W=work-$N
node build.mjs $W/page.html $N >/dev/null
node shot.mjs "$W/page.html?v=$N&bg=glass&behind=weather&hover=on" $W glass-hover &
node shot.mjs "$W/page.html?v=$N&bg=themed&hover=on" $W themed-hover &
node shot.mjs "$W/page.html?v=$N&bg=glass&behind=weather&layout=all&tint=red" $W all-red &
node shot.mjs "$W/page.html?v=$N&bg=clear&behind=weather&hover=on" $W clear-hover &
wait
