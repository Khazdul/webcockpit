#!/bin/bash
# Runs a command on an X11 of its own: Xvfb where there is one (GitHub), else an Xwayland with a
# window of its own on the owner's hidden workspace 8. x11.sh <command...>
# WM=<program>: a window manager in it.
# The number is asked for by name and looked up first. Never `-displayfd`: it takes no lock, and once took
# the socket's file from the desktop's own Xwayland (2026-12-23).
t=$(mktemp -d)
for _ in $(seq 50); do
  n=$((100 + RANDOM % 900))
  [ -e "/tmp/.X11-unix/X$n" ] || [ -e "/tmp/.X$n-lock" ] || break
  n=
done
[ -n "$n" ] || { echo "no free X11 number"; exit 1; }
if command -v Xvfb > /dev/null; then
  Xvfb ":$n" -screen 0 2600x1700x24 -nolisten tcp > "$t/log" 2>&1 & echo $! > "$t/pid"
else
  hyprctl dispatch "hl.dsp.exec_cmd(\"echo \$\$ > $t/pid; exec Xwayland :$n -geometry 2600x1700 -noreset > $t/log 2>&1\", { workspace = \"${WS:-8} silent\", float = true })" > /dev/null
fi
for _ in $(seq 100); do [ -s "$t/pid" ] && [ -S "/tmp/.X11-unix/X$n" ] && break; sleep 0.1; done
x=$(cat "$t/pid")
trap 'kill $wm 2> /dev/null; grep -qa -- ":$n" "/proc/$x/cmdline" && kill "$x"; rm -rf "$t"' EXIT
[ -S "/tmp/.X11-unix/X$n" ] || { echo "no X11"; cat "$t/log"; exit 1; }
unset WAYLAND_DISPLAY WAYLAND_SOCKET; export DISPLAY=:$n XDG_SESSION_TYPE=x11
[ -n "$WM" ] && { $WM > "$t/wm" 2>&1 & wm=$!; sleep 1; }
"$@"
