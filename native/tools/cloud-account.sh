#!/bin/bash
# See cloud-account.ts.
cd "$(dirname "$0")/../.." || exit 1
o=$(mktemp --suffix=.mjs); trap 'rm -f "$o"' EXIT
node_modules/.bin/esbuild native/tools/cloud-account.ts --bundle --platform=node --format=esm --log-level=error --define:import.meta.env='{}' --outfile="$o" && node "$o" "$@"
