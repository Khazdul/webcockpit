#!/bin/bash
# M43 (stage 98, goal 2): the quiet page's final series. ABBA by build (m r1, f r1, f r2, m r2); each round, shuffled:
# Firefox frame_rate 0 still, pulse, group (the change), default Firefox and Chromium pulse, group (controls; still as the
# reference). Two runs a state per build. dist-m98 = bench/98-main, dist-f98 = bench/98-feat.
# Then: node notes/research/latency/reduce-m43.mjs (the idle watts and CPU, and the text by time, r8 F6).
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s98
mkdir -p "$S"
for d in dist-m98 dist-f98; do [ -f "$S/$d/index.html" ] || { echo "ABORT: no $S/$d" >&2; exit 1; }; done
for br in "m 1" "f 1" "f 2" "m 2"; do set -- $br; b=$1; r=$2
  tb=bench/98-$([ $b = m ] && echo main || echo feat)
  env S93=$S BLOCK_NAME=m43-$b-r$r DIST_NAME=dist-${b}98 TRIAL_BRANCH=$tb NOTE="M43 build $b" ROUNDS=$r CLIENTS="firefox0 firefox chromium" STATES="still pulse group" notes/research/latency/series-98-m43.sh > $S/m43-$b-r$r.log 2>&1 || { echo "ABORT: m43-$b-r$r failed ($S/m43-$b-r$r.log)" >&2; exit 1; }
done
node notes/research/latency/reduce-m43.mjs > $S/m43-reduced.txt 2>&1
