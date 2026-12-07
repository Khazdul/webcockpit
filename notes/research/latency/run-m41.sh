#!/bin/bash
# M41 (stage 97, goal 5): the final comparison series, one build (dist-f97b = bench/97-feat d163541e) against tt++ (direct and
# through MMapper) and Mudlet through MMapper. ABBA by power profile: performance r1, balanced r2... (p r1, b r1, b r2, p r2),
# each block every state once, shuffled (series-97-m41.sh). The profile goes back to balanced at the end and on any failure.
# EXCLUDE_B: a cut for the balanced blocks (time). Dumps ~/.cache/webcockpit-latency/s97/m41-*.
cd /home/ole/proj/webcockpit
S=$HOME/.cache/webcockpit-latency/s97
restore() { powerprofilesctl set balanced; echo "# $(date +%T) profile restored: $(powerprofilesctl get)" >> $S/m41-run.log; }
trap restore EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
for pr in "p 1" "b 1" "b 2" "p 2"; do set -- $pr; p=$1; r=$2
  prof=$([ $p = p ] && echo performance || echo balanced)
  ex=; [ $p = b ] && ex=$EXCLUDE_B
  [ -e $S/m41-stop ] && { echo "# $(date +%T) stopped before $p r$r (m41-stop)" >> $S/m41-run.log; break; }
  [ $p = b ] && [ -s $S/m41-exclude-b ] && ex=$(cat $S/m41-exclude-b)
  echo "# $(date +%T) block m41-$p-r$r ($prof)${ex:+ EXCLUDE $ex}" >> $S/m41-run.log
  env S93=$S BLOCK_NAME=m41-$p-r$r PROFILE=$prof ROUND=$r NOTE="M41" ${ex:+EXCLUDE="$ex"} notes/research/latency/series-97-m41.sh > $S/m41-$p-r$r.log 2>&1
  echo "# $(date +%T) block m41-$p-r$r exit $?" >> $S/m41-run.log
done
