#!/bin/bash
# M37: the final series, ABBA by build (m r1, f r1, f r2, m r2); each: night (u, c; strip check on main's frame_rate 0),
# cloudy (u), a day with balloons (u). dist-m96 = bench/96-main, dist-f96 = bench/96-feat.
cd /home/ole/proj/webcockpit
S=$HOME/.cache/webcockpit-latency/s96
for br in "m 1" "f 1" "f 2" "m 2"; do set -- $br; b=$1; r=$2
  tb=bench/96-$([ $b = m ] && echo main || echo feat)
  strip=; [ $b = m ] && strip="stripph+none"
  env S93=$S BLOCK_NAME=m37-$b-r$r-n DIST_NAME=dist-${b}96 TRIAL_BRANCH=$tb NOTE="M37 build $b" CLOCK=night SKIES=quiet ROUNDS=$r CANDS="none wxoff $strip" SCENES="u c" EXCLUDE='^(firefox|chromium)\|.*stripph' notes/research/latency/series-96.sh > $S/m37-$b-r$r-n.log 2>&1
  env S93=$S BLOCK_NAME=m37-$b-r$r-c DIST_NAME=dist-${b}96 TRIAL_BRANCH=$tb NOTE="M37 build $b" WEATHER=clouds SKIES=quiet ROUNDS=$r CANDS="none" SCENES=u notes/research/latency/series-96.sh > $S/m37-$b-r$r-c.log 2>&1
  env S93=$S BLOCK_NAME=m37-$b-r$r-b DIST_NAME=dist-${b}96 TRIAL_BRANCH=$tb NOTE="M37 build $b" SKIES=quiet ROUNDS=$r CANDS="bal:10" SCENES=u notes/research/latency/series-96.sh > $S/m37-$b-r$r-b.log 2>&1
done
