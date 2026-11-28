#!/bin/sh
# Rebuild variant 16 and shoot: ./work-16/go.sh name "query" [--scale 2]   (run in round2-src/)
set -e
node work-16/gen.mjs >/dev/null
node build.mjs work-16/page.html 16 >/dev/null
name=$1; q=$2; shift 2
node shot.mjs "work-16/page.html?v=16&$q" work-16 "$name" "$@"
