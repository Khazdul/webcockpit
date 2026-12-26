#!/bin/bash
# Builds the app of the worktree this file is in, into a target folder of its own, at most two at
# a time on this machine: tools/lab-build.sh. Its last line is the program's path.
cd "$(dirname "$0")/../app" || exit 1
name=$(basename "$(git rev-parse --show-toplevel)"); name=${name#webcockpit-}
target=~/.cache/webcockpit-native-$name
[ -d "$target" ] || cp -r --reflink=auto ~/.cache/webcockpit-native-target "$target"
# (Quick to build again; a release is built without these.)
export CARGO_PROFILE_RELEASE_LTO=off CARGO_PROFILE_RELEASE_INCREMENTAL=true CARGO_PROFILE_RELEASE_DEBUG=false
export PATH=~/.cargo/bin:$PATH
exec 8> /tmp/lab-build.1 9> /tmp/lab-build.2
until flock -n 8 || flock -n 9; do sleep 1; done
nice cargo "${@:-build}" --release --target-dir "$target" 2>&1 | grep -v '^ *Compiling' | tail -60
[ "${PIPESTATUS[0]}" = 0 ] || exit 1
echo "$target/release/mumecockpit"
