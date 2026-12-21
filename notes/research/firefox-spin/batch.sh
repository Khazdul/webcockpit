#!/usr/bin/env bash
# One run after the other (never two at once): batch.sh <log> "<scenario args>" ... A run given up for heat is tried twice more.
cd "$(dirname "$0")" || exit 1
log=$1; shift
for a in "$@"; do
  for try in 1 2 3; do
    while pgrep -f '^node run.mjs' > /dev/null; do sleep 1; done
    timeout 400 node run.mjs $a > "$log.one" 2>&1; cat "$log.one" >> "$log"
    grep -q 'given up' "$log.one" || break
  done
done
rm -f "$log.one"
