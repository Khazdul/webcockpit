#!/bin/bash
# Stage 101 M61 (review r29 F3): before each state, no process outside the bench may be busy. One top sample over
# 5 s; a process above 20 % of a core that is not the bench's own (the given pids and their descendants: the
# harness and its browser; this script) makes it wait 60 s and look again, at most 10 times;
# then exit 1 (the run stops). Each look prints one line (OK or BUSY with the processes), for the block's log.
#   guard-m61.sh <pid> ...
LIMIT=${GUARD_LIMIT:-20} TRIES=${GUARD_TRIES:-10} WAIT=${GUARD_WAIT:-60}
mine() { # the pids of the given trees (the pids and their descendants) and this script's, one a line
  ps -eo pid=,ppid= | awk -v roots="$*" -v self=$$ '
    { pp[$1] = $2; kids[$2] = kids[$2] " " $1 }
    END {
      n = split(roots " " self, r, " ")
      for (i = 1; i <= n; i++) if (r[i] != "") q[++m] = r[i]
      while (m > 0) { x = q[m--]; if (x in out) continue; out[x] = 1; k = split(kids[x], c, " "); for (j = 1; j <= k; j++) q[++m] = c[j] }
      for (x in out) print x
    }'
}
for try in $(seq "$TRIES"); do
  own=" $(mine "$@" | paste -sd' ') "
  busy=$(LC_ALL=C top -b -n 2 -d 5 -w 512 -o %CPU 2>/dev/null | awk '/^top/{n++} n==2 && $1 ~ /^[0-9]+$/' |
    awk -v own="$own" -v lim="$LIMIT" '$9 + 0 > lim && index(own, " " $1 " ") == 0 { printf "%s%s:%s:%s", sep, $1, $12, $9; sep = " " }')
  if [ -z "$busy" ]; then echo "$(date +%T) OK (nothing outside the bench over $LIMIT % over 5 s)"; exit 0; fi
  echo "$(date +%T) BUSY try $try/$TRIES: $busy"
  [ "$try" -lt "$TRIES" ] && sleep "$WAIT"
done
echo "$(date +%T) STOP: still busy after $TRIES tries"
exit 1
