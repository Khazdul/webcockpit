#!/bin/bash
# STAGE 98: DO NOT RUN (glass-97.sh is retired; run-m44.sh and glass-98.sh replace them).
echo "run-m38.sh is retired (stage 98)" >&2; exit 1
# M38: 4d708cdf (dist-m97 = bench/96-main, the compositor flight) against main (dist-t97 = trial/97: bal-clock:timer is
# ADR 0196's timer, bal-clock:frames the compositor flight in the same build), Firefox frame_rate 0, default Firefox as
# reference; power-saver (the battery proxy) and balanced; ABBA by build (m r1, t r1, t r2, m r2). BLOCK=m38c.
G=$(cd "$(dirname "$0")" && pwd)/glass-97.sh
S=$HOME/.cache/webcockpit-latency/s97
B=${BLOCK:-m38c}
trap 'powerprofilesctl set balanced' EXIT
for br in "m 1" "t 1" "t 2" "m 2"; do set -- $br; b=$1; r=$2
  if [ $b = m ]; then d=dist-m97; c="bal:10"; x='^firefox\|'; else d=dist-t97; c="bal:10,bal-seed:1,bal-clock:timer bal:10,bal-seed:1,bal-clock:frames"; x='^firefox\|.*bal-clock:frames'; fi
  env BLOCK_NAME=$B-$b-r$r DIST_NAME=$d PROFS="power-saver balanced" CLIENTS="firefox0 firefox" CANDS="$c" ROUNDS=$r \
    EXCLUDE="$x" N=80 IDLE=70 CAP_SECS=60 "$G" > $S/$B-$b-r$r.log 2>&1
done
