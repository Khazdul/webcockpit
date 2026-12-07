#!/bin/bash
# M43b (stage 98, goal 2): M43 again on the final feat build (77fc9c43, the group miss fixed), BAAB by build
# (f r3, m r3, m r4, f r4; rounds 3-4 so the dumps sit beside M43's), every state as M43; then two extra feat
# blocks (r5, r6) of Firefox frame_rate 0 group and pulse only, to count the asap test's hits.
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s98
for d in dist-m98 dist-f98; do [ -f "$S/$d/index.html" ] || { echo "ABORT: no $S/$d" >&2; exit 1; }; done
run() { b=$1; r=$2; shift 2
  tb=bench/98-$([ $b = m ] && echo main || echo feat)
  env S93=$S BLOCK_NAME=m43-$b-r$r DIST_NAME=dist-${b}98 TRIAL_BRANCH=$tb NOTE="M43b build $b" ROUNDS=$r "$@" notes/research/latency/series-98-m43.sh > $S/m43-$b-r$r.log 2>&1 || { echo "ABORT: m43-$b-r$r failed" >&2; exit 1; }
}
for br in "f 3" "m 3" "m 4" "f 4"; do set -- $br; run $1 $2 CLIENTS="firefox0 firefox chromium" STATES="still pulse group"; done
for r in 5 6; do run f $r CLIENTS="firefox0" STATES="group pulse"; done
node notes/research/latency/reduce-m43.mjs m43-f-r3 m43-m-r3 m43-m-r4 m43-f-r4 m43-f-r5 m43-f-r6 > $S/m43b-reduced.txt 2>&1
