#!/bin/sh
# sh work-80/shots.sh NN [names...]  (run in round5-src/)
n=$1
p=work-$n/page.html
node shot.mjs "$p?v=$n&bg=glass&behind=weather&hover=on" work-$n glass-hover &
node shot.mjs "$p?v=$n&bg=themed&hover=on" work-$n themed-hover &
node shot.mjs "$p?v=$n&bg=glass&behind=weather&layout=all&tint=red" work-$n all-red &
node shot.mjs "$p?v=$n&bg=clear&behind=weather&hover=on" work-$n clear-hover &
wait
