#!/bin/bash
# The map in all of another screen while one plays on in the client's window: full-seen.sh <name>, in a
# compositor of its own with two outputs. Pictures <name>-map.png, <name>-client.png and <name>-back.png. Needs grim and wtype.
cd "$(dirname "$0")/../../.." || exit 1
out=$(realpath -m "$1"); SECS=60
. platforms/linux/tools/nested.sh
export HYPRLAND_INSTANCE_SIGNATURE="$n" # never the player's
for o in one two; do hyprctl -i "$n" output create headless $o > /dev/null; done; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ monitor = "one" })' > /dev/null
mume=$((port + 1)); mkdir -p "$t/app"
node tools/lab-mume.ts $mume 60 > "$t/mume.log" & lab=$!
trap 'kill $app $srv $lab 2>/dev/null; kill $inner; rm -rf "$t"' EXIT
for _ in $(seq 100); do grep -q rooms "$t/mume.log" && break; sleep 0.1; done
"$bin" --enter --tcp 127.0.0.1:$mume --dir "$t/app" > "$t/app.log" 2>&1 & app=$!
sleep 2.5; to focus mumecockpit
say Gittan; say pw 1.5; say group; say '#panes map window' 1
state() { hyprctl -i "$n" clients -j | python3 -c "
import json,sys
for c in json.load(sys.stdin): print('  ', c['class'], 'on', c['monitor'], 'at', c['at'], c['size'], 'full screen', c['fullscreen'])"; }
hyprctl -i "$n" dispatch "hl.dsp.window.move({ monitor = \"two\", window = \"address:$(at mumecockpit-map)\" })" > /dev/null; sleep 0.5
to focus mumecockpit; state
se Alt+m; sleep 1; echo "Alt+M:"; state
hyprctl -i "$n" activewindow -j | grep '"class"'
to focus mumecockpit; # (By their place: wtype's first letter sits where Escape does.)
se w a l k Space 3 Enter; sleep 1; se s a y Space o v e r Space t h e Space h i l l s
grim -o two "$out-map.png"; grim -o one "$out-client.png"
se Esc; sleep 1; echo "Esc:"; state
grim -o two "$out-back.png"
tail -3 "$t/app.log"
