#!/bin/bash
# M40 (stage 97, lead 3): the quiet page's states and the fix candidates, two rounds; each round: Firefox frame_rate 0 with every
# state and candidate (shuffled), then default Firefox with still, pulse, group. dist-q97 = trial/97q.
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s97
[ -n "$M40B" ] || for r in 1 2; do
  env S93=$S BLOCK_NAME=m40-r$r-f0 NOTE="M40" ROUNDS=$r CLIENTS=firefox0 STATES="still clock tmempty timers pulse group mark pulse-t100 pulse-t50 pulse-steps group-notrans group-t50 group-steps" notes/research/latency/series-97-m40.sh > $S/m40-r$r-f0.log 2>&1
  env S93=$S BLOCK_NAME=m40-r$r-ff NOTE="M40" ROUNDS=$r CLIENTS=firefox STATES="still pulse group" notes/research/latency/series-97-m40.sh > $S/m40-r$r-ff.log 2>&1
done
# M40b: default Firefox with the timer-stepped candidates (q-pulse:50, q-gp:50) against the states, two rounds.
if [ -n "$M40B" ]; then for r in 1 2; do
  env S93=$S BLOCK_NAME=m40b-r$r NOTE="M40b" ROUNDS=$r CLIENTS=firefox STATES="still pulse pulse-t50 group group-t50" notes/research/latency/series-97-m40.sh > $S/m40b-r$r.log 2>&1
done; fi
