#!/bin/bash
# The desktop's notices (src/notices.rs) against a stand-in, on a session bus of its own: nothing reaches the player's desktop.
cd "$(dirname "$0")/.." || exit 1
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
mkdir -m 700 "$t/run"
export CARGO_HOME="${CARGO_HOME:-$HOME/.cargo}" RUSTUP_HOME="${RUSTUP_HOME:-$HOME/.rustup}" TARGET="${TARGET:-$HOME/.cache/webcockpit-native-linux}"
cargo test --release --target-dir "$TARGET" --no-run || exit 1
env -u DISPLAY -u WAYLAND_DISPLAY HOME="$t" XDG_RUNTIME_DIR="$t/run" NOTICES_OF_ITS_OWN=1 dbus-run-session -- bash -c '
  python3 tools/notices-service.py & sleep 1
  cargo test --release --target-dir "$TARGET" -- --ignored takes_the_place; r=$?; sleep 0.3; kill %1; exit $r'
