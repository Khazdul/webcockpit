#!/bin/bash
# M39 (stage 97, lead 2): Chromium's night on the placeholders, the short final series. ABBA by build (m r1, f r1, f r2, m r2);
# each round: night u and c in Chromium, night u in Firefox frame_rate 0 and default Firefox (controls), weather-off Chromium u
# (reference), tt++ through MMapper (u, c). dist-m97b = bench/97-main, dist-f97b = bench/97-feat (main/feat + BENCH95 + BENCH96).
cd /home/ole/proj/webcockpit
S=$HOME/.cache/webcockpit-latency/s97
[ -n "$M39X" ] || for br in "m 1" "f 1" "f 2" "m 2"; do set -- $br; b=$1; r=$2
  tb=bench/97-$([ $b = m ] && echo main || echo feat)
  env S93=$S BLOCK_NAME=m39-$b-r$r DIST_NAME=dist-${b}97b TRIAL_BRANCH=$tb NOTE="M39 build $b" CLOCK=night SKIES=quiet ROUNDS=$r CANDS="none wxoff" SCENES="u c" EXCLUDE='^firefox0?\|(c |u off)|^chromium\|c off' notes/research/latency/series-96.sh > $S/m39-$b-r$r.log 2>&1
done
# M39x: default Firefox night u again (its code path is identical on both builds; r1/r2 read +1.7-2.2 ms on f), BAAB: f r3, m r3, m r4, f r4.
if [ -n "$M39X" ]; then for br in "f 3" "m 3" "m 4" "f 4"; do set -- $br; b=$1; r=$2
  tb=bench/97-$([ $b = m ] && echo main || echo feat)
  env S93=$S BLOCK_NAME=m39x-$b-r$r DIST_NAME=dist-${b}97b TRIAL_BRANCH=$tb NOTE="M39x build $b" CLOCK=night SKIES=quiet ROUNDS=$r CANDS="none" SCENES="u" CLIENTS="firefox chromium" notes/research/latency/series-96.sh > $S/m39x-$b-r$r.log 2>&1
done; fi
