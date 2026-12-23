#!/bin/bash
# See undo-stray-start.ts. undo-stray-start.sh <folder> [--do | --check] [--runs id,id] [--comm n,n...]
folder=$(realpath -e -- "$1") && [ -f "$folder/data.sqlite" ] && [ -f "$folder/lock" ] || { echo "no folder of the app: $1"; exit 1; }
shift
# The app's own lock, held to the end of this: no start can come between.
exec 9< "$folder/lock"
flock -n 9 || { echo 'The app is open on that folder. Nothing was done.'; exit 1; }
cd "$(dirname "$0")/../.." || exit 1
o=$(mktemp --suffix=.mjs); trap 'rm -f "$o"' EXIT
node_modules/.bin/esbuild native/tools/undo-stray-start.ts --bundle --platform=node --format=esm --log-level=error --define:import.meta.env='{}' --outfile="$o" && node --disable-warning=ExperimentalWarning "$o" "$folder" "$@"
