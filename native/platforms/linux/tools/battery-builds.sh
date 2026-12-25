#!/bin/bash
# The two programs battery.py compares, each from a commit and as a release is built: battery-builds.sh [<lab>] [<main>]
# (else native/lab and main as they are), and what each reads from public/ (the map, the fonts) beside it. They lie in ~/.cache/webcockpit-battery until this is run again.
repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel) || exit 1
all=$HOME/.cache/webcockpit-battery; mkdir -p "$all"
modules=$(realpath "$repo/node_modules")
export PATH=~/.cargo/bin:$PATH
one() { # name commit
  local src=$all/src-$1 hash
  hash=$(git -C "$repo" rev-parse --short=8 "$2^{commit}") || return 1
  [ -d "$src" ] || git -C "$repo" worktree add -q --detach "$src" "$hash" || return 1
  git -C "$src" checkout -q --detach "$hash" || return 1
  [ -e "$src/node_modules" ] || ln -s "$modules" "$src/node_modules"
  touch "$src/native/app/build.rs"
  (cd "$src/native/app" && nice cargo build --release --target-dir "$all/target-$1" 2>&1 | grep -v '^ *Compiling' | tail -5) || return 1
  grep -qa "$hash" "$all/target-$1/release/mumecockpit" || { echo "$1: no build of $hash"; return 1; }
  rm -rf "${all:?}/assets-$1" && cp -r "$src/public" "$all/assets-$1" && git -C "$repo" worktree remove --force "$src" &&
    cp "$all/target-$1/release/mumecockpit" "$all/$1.new" && mv "$all/$1.new" "$all/$1" && echo "$hash" > "$all/$1.commit" && echo "$1 is $hash: $all/$1"
}
one main "${2:-main}" && one lab "${1:-native/lab}"
