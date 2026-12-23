#!/bin/bash
# The keyring over D-Bus (src/keyring_bus.rs) beside secret-tool, with a session bus and a
# gnome-keyring of its own: the player's are not touched.
cd "$(dirname "$0")/.." || exit 1
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
mkdir -m 700 "$t/run" "$t/data"
cargo test --release --target-dir "${TARGET:-$HOME/.cache/webcockpit-native-linux}" --no-run || exit 1
env -u DISPLAY -u WAYLAND_DISPLAY -u GNOME_KEYRING_CONTROL HOME="$t" XDG_RUNTIME_DIR="$t/run" XDG_DATA_HOME="$t/data" KEYRING_OF_ITS_OWN=1 \
  CARGO_HOME="${CARGO_HOME:-$HOME/.cargo}" RUSTUP_HOME="${RUSTUP_HOME:-$HOME/.rustup}" TARGET="${TARGET:-$HOME/.cache/webcockpit-native-linux}" \
  dbus-run-session -- bash -c 'echo -n pw | gnome-keyring-daemon --unlock --components=secrets > /dev/null; cargo test --release --target-dir "$TARGET" -- --ignored secret_tool'
