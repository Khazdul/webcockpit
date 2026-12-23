#!/bin/bash
# Runs a command in a desktop that shows nothing, for a machine without a screen (a container, GitHub's):
# desktop.sh x11|gnome|kde|weston <command...>. The window manager is the desktop's own (Mutter, KWin).
which=$1; shift
here=$(cd "$(dirname "$0")" && pwd)
case $which in
  x11) exec "$here/x11.sh" "$@" ;;
  weston) exec "$here/headless.sh" "$@" ;;
esac
export XDG_RUNTIME_DIR; XDG_RUNTIME_DIR=$(mktemp -d); chmod 700 "$XDG_RUNTIME_DIR"
log=$XDG_RUNTIME_DIR/log
unset DISPLAY WAYLAND_DISPLAY
if [ -z "$IN_A_BUS" ]; then IN_A_BUS=1 dbus-run-session -- "$0" "$which" "$@"; code=$?; rm -rf "$XDG_RUNTIME_DIR"; exit $code; fi
case $which in
  gnome) mutter --headless --wayland --no-x11 --virtual-monitor 2600x1700 --wayland-display=desk > "$log" 2>&1 & ;;
  kde) kwin_wayland --virtual --width 2600 --height 1700 --no-lockscreen --socket desk > "$log" 2>&1 & ;;
  *) echo "x11, gnome, kde or weston"; exit 1 ;;
esac
wm=$!; trap 'kill $wm; rm -rf "$XDG_RUNTIME_DIR"' EXIT
for _ in $(seq 150); do [ -S "$XDG_RUNTIME_DIR/desk" ] && break; sleep 0.1; done
[ -S "$XDG_RUNTIME_DIR/desk" ] || { echo "$which did not start"; cat "$log"; exit 1; }
sleep 1
WAYLAND_DISPLAY=desk "$@"; code=$?
[ $code = 0 ] || tail -20 "$log"
exit $code
