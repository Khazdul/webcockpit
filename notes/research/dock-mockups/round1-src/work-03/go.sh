#!/bin/sh
# usage: go.sh NN name "query" [scale]
cd "$(dirname "$0")/.." || exit 1
NN=$1; name=$2; q=$3; sc=${4:-1}
node shot.mjs "work-$NN/page.html?v=$NN$q" work-$NN "$name" --scale $sc
