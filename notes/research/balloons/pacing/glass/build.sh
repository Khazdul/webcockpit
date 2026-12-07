#!/bin/sh
# Builds glass-cap into ~/.cache/webcockpit-latency/s98/glass-cap (the protocol from Hyprland's source tree).
set -e
cd "$(dirname "$0")"
X=${WLR_SCREENCOPY_XML:-/home/ole/src/hyprland-src/protocols/wlr-screencopy-unstable-v1.xml}
O=${OUT:-$HOME/.cache/webcockpit-latency/s98}
mkdir -p "$O/glass-build"
wayland-scanner client-header "$X" "$O/glass-build/wlr-screencopy-unstable-v1-client-protocol.h"
wayland-scanner private-code "$X" "$O/glass-build/wlr-screencopy-unstable-v1-protocol.c"
gcc -O2 -Wall -Wno-unused-parameter -Wno-misleading-indentation -I"$O/glass-build" -o "$O/glass-cap" glass-cap.c "$O/glass-build/wlr-screencopy-unstable-v1-protocol.c" -lwayland-client -lm
echo "$O/glass-cap"
