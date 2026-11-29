#!/bin/bash
# bash work-70/shots.sh NN  (in round5-src/): build and shoot the brief's four states
cd "$(dirname "$0")/.." || exit 1
N=$1
node build.mjs work-$N/page.html $N >/dev/null || exit 1
shoot() { node shot.mjs "work-$N/page.html?v=$N&$1" work-$N "$2" "${@:3}" >/dev/null; }
shoot "bg=glass&behind=weather&hover=on" glass-hover &
shoot "bg=themed&hover=on" themed-hover &
shoot "bg=glass&behind=weather&layout=all&tint=red" all-red &
shoot "bg=clear&behind=weather&hover=on" clear-hover &
shoot "bg=glass&behind=weather&hover=on&tint=blue" glass-blue &
shoot "bg=glass&behind=weather&hover=on" glass-hover2 --scale 2 &
wait
echo done $N
