#!/bin/sh
# In a container of another system, as root: installs its desktops and runs the scenes in each with the unpacked
# package (/apps/squashfs-root), from the repository's root:
# other-system.sh <name for the pictures> <x11|gnome|kde|weston>...
name=$1; shift
export PATH=/node/bin:$PATH
if command -v apt-get > /dev/null; then
  apt-get update -q > /dev/null
  DEBIAN_FRONTEND=noninteractive apt-get install -yq --no-install-recommends bash procps xvfb libegl1 libgles2 libgl1-mesa-dri libwayland-egl1 libwayland-cursor0 libxkbcommon0 libxkbcommon-x11-0 libx11-xcb1 libxcursor1 libxi6 libxrandr2 libatomic1 fontconfig > /tmp/i 2>&1 || { cat /tmp/i; exit 1; }
elif command -v dnf > /dev/null; then
  dnf install -yq procps-ng dbus-daemon mutter kwin-wayland xorg-x11-server-Xvfb mesa-dri-drivers mesa-libEGL mesa-libGLES libwayland-egl libwayland-cursor libxkbcommon-x11 libX11-xcb libXcursor libXi libXrandr libatomic fontconfig > /tmp/i 2>&1 || { cat /tmp/i; exit 1; }
else
  pacman -Syu --noconfirm --needed libatomic procps-ng dbus mutter kwin mesa libxkbcommon-x11 libxcursor libxi libxrandr fontconfig > /tmp/i 2>&1 || { tail -30 /tmp/i; exit 1; }
fi
# (KWin asks for a right that a container does not give, and is not started without it.)
command -v setcap > /dev/null && [ -e /usr/bin/kwin_wayland ] && setcap -r /usr/bin/kwin_wayland
bad=0
for desktop; do
  echo "== $name, $desktop"
  bash native/platforms/linux/tools/desktop.sh "$desktop" node native/tools/scenes.mjs --app /apps/squashfs-root/usr/bin/mumecockpit --out "/pictures/$name-$desktop" --slow 3 --jobs 2 $([ "$desktop" = gnome ] && echo --title 35) || bad=1
done
exit $bad
