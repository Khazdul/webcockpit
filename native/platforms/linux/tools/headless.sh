#!/bin/bash
# Runs a command in a Weston of its own that shows nothing: for a machine
# without a screen (GitHub's). headless.sh <command...>
export XDG_RUNTIME_DIR; XDG_RUNTIME_DIR=$(mktemp -d); chmod 700 "$XDG_RUNTIME_DIR"
weston --backend=headless --renderer=gl --width=2600 --height=1700 --idle-time=0 --socket=scenes > "$XDG_RUNTIME_DIR/log" 2>&1 & weston=$!
trap 'kill $weston; rm -rf "$XDG_RUNTIME_DIR"' EXIT
for _ in $(seq 100); do [ -S "$XDG_RUNTIME_DIR/scenes" ] && break; sleep 0.1; done
[ -S "$XDG_RUNTIME_DIR/scenes" ] || { cat "$XDG_RUNTIME_DIR/log"; exit 1; }
WAYLAND_DISPLAY=scenes "$@"
