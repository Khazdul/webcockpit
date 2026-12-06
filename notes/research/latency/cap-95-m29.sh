#!/bin/bash
# M23's switch check (M29f: any candidate, CAND; names CAPN): the screen captured by grim (Hyprland screencopy) as fast as it goes, a band 40 px high at y 150 (logical), while a
# bench run shows a mixed sky (MIX) with wx-page:auto. Frames named by epoch ms. Client in $1.
cd /home/ole/proj/webcockpit
export S93=$HOME/.cache/webcockpit-latency/s95 DIST_NAME=${DIST_NAME:-dist-t95e}
c=$1; F=$S93/${CAPN:-cap29}-$c/frames; mkdir -p $F
( sleep 25; grim -s 0.5 $S93/${CAPN:-cap29}-$c/full.png; end=$((SECONDS+${CAPS:-200})); while [ $SECONDS -lt $end ]; do grim -g "0,150 1728x40" -t ppm $F/$(date +%s%3N).ppm; done ) &
GP=$!
BLOCK_NAME=${CAPN:-cap29}-$c N=${N:-250} ROUNDS=1 CLIENTS=$c SKIES=mixed MIX=${MIX:-5:5} PAIRS="u|${CAND:-wx-page:auto:2d}" ONLY="^$c\|" bash notes/research/latency/series-95-m21.sh > $S93/${CAPN:-cap29}-$c.console 2>&1
kill $GP 2>/dev/null; wait
ls $F | wc -l
