#!/bin/bash
# The app and a real notice service (swaync) in a compositor and on a session bus of their own: notices-seen.sh out.png.
# A picture of the notices; then one is pressed, and the app must come forward. Needs swaync, grim and wtype.
[ -n "$NOTICES_OF_ITS_OWN" ] || { env NOTICES_OF_ITS_OWN=1 GTK_USE_PORTAL=0 dbus-run-session -- "$0" "$@" 2>&1 | grep -v "^\[LOG\]\|^dbus-daemon\|xdg-desktop\|^\*\* \|^$"; exit; }
cd "$(dirname "$0")/../../.." || exit 1
out=$(realpath -m "$1"); SECS=60
. platforms/linux/tools/nested.sh
export XDG_CONFIG_HOME="$t"
export HYPRLAND_INSTANCE_SIGNATURE="$n" # never the player's: the app asks it for the focus
# (A window nobody sees is not drawn in; an output without a screen is.)
hyprctl -i "$n" output create headless seen > /dev/null; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ monitor = "seen" })' > /dev/null
swaync > "$t/swaync.log" 2>&1 & nc=$!
"$bin" --tcp 127.0.0.1:$port --enter --dir "$t/app" > "$t/app.log" 2>&1 & app=$!
sleep 3
# Another program has the keys.
alacritty --class other -e sh -c 'echo Another program has the keys.; sleep 40' > /dev/null 2>&1 & other=$!
trap 'kill $app $srv $nc $other 2>/dev/null; kill $inner; rm -rf "$t"' EXIT
sleep 1
to focus mumecockpit
say '#notice test' 1
hyprctl -i "$n" dispatch 'hl.dsp.focus({ window = "class:other" })' > /dev/null
sleep 6.5
grim -o seen "$out"
hyprctl -i "$n" clients -j | python3 -c "
import json,sys
for c in json.load(sys.stdin): print(c['class'], '|', c['title'], '| focus', c['focusHistoryID'], '| urgent', c.get('urgent'))"
gdbus call --session --dest org.freedesktop.Notifications --object-path /org/freedesktop/Notifications --method org.freedesktop.Notifications.GetServerInformation
swaync-client --count
dbus-monitor --session "interface=org.freedesktop.Notifications,type=signal" > "$t/signals" & sleep 0.3
swaync-client -ad
sleep 1
hyprctl -i "$n" activewindow -j | grep '"class"\|"title"'
echo "notices left: $(swaync-client --count)"
grep -A2 "member=A" "$t/signals"
tail -3 "$t/app.log"
