#!/bin/bash
# M37h: the balloon block again after the asap test's fix (3.5 ms), ABBA: m r3, f r3, f r4, m r4.
# dist-m96 = bench/96-main, dist-f96h = bench/96-feat with 3bc332ef and the gaps recorder.
cd /home/ole/proj/webcockpit
S=$HOME/.cache/webcockpit-latency/s96
for br in "m 3" "f 3" "f 4" "m 4"; do set -- $br; b=$1; r=$2
  d=dist-m96; [ $b = f ] && d=dist-f96h
  env S93=$S BLOCK_NAME=m37h-$b-r$r-b DIST_NAME=$d TRIAL_BRANCH=bench/96-$([ $b = m ] && echo main || echo feat) NOTE="M37h build $b" SKIES=quiet ROUNDS=$r CANDS="bal:10" SCENES=u notes/research/latency/series-96.sh > $S/m37h-$b-r$r-b.log 2>&1
done
