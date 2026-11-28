#!/bin/sh
# Rebuild variant 15 and shoot: ./work-15/go.sh name "query" [--scale 2]   (run in round2-src/)
set -e
node work-15/gen.mjs >/dev/null
node build.mjs work-15/page.html 15 >/dev/null
name=$1; q=$2; shift 2
node shot.mjs "work-15/page.html?v=15&$q" work-15 "$name" "$@"
