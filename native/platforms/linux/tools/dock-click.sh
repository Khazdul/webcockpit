#!/bin/bash
# A double click on the button that takes a pane home: its window goes at the
# first click, and the second must not land on the cross of the pane that stood
# behind. A click that comes later is meant. APP=... : another build.
cd "$(dirname "$0")/../../.." || exit 1
MORE=' dwindle = { force_split = 2 },' # (The new window to the right, over the panes.)
. platforms/linux/tools/nested.sh
"$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" > "$t/app.log" 2>&1 & app=$!; sleep 2
say Ole; say x 1.5
# Nothing is saved of the settings until a pane is hidden.
hidden() { python3 -c "
import sqlite3,sys
sys.exit(not sqlite3.connect('$t/app/data.sqlite').execute(\"select count(*) from records where store='settings'\").fetchone()[0])"; }
twice() {
  local x y w h
  say '#panes comm window' 1.5
  read -r x y < <(hyprctl -i "$n" clients -j | python3 -c "
import json,sys
c=[c for c in json.load(sys.stdin) if c['class']=='mumecockpit-comm'][0]; print(c['at'][0]+c['size'][0]-9, c['at'][1]+12)")
  read -r w h < <(hyprctl -i "$n" monitors -j | python3 -c "
import json,sys
m=json.load(sys.stdin)[0]; print(int(m['width']/m['scale']), int(m['height']/m['scale']))")
  NESTED=1 python3 platforms/linux/tools/pointer.py "$w" "$h" move "$x" "$y" down up wait "$1" down up; sleep 1
}
for ms in 90 250; do twice $ms; want "the first click takes it home ($ms ms)" 0; hidden && { echo 'FAIL the second click hid a pane'; bad=1; } || echo 'ok   the second click hides nothing'; done
twice 1200; hidden && echo 'ok   a later click on the cross hides its pane' || { echo 'FAIL a later click on the cross hides its pane'; bad=1; }
exit ${bad:-0}
