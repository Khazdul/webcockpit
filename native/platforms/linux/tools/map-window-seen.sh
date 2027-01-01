#!/bin/bash
# The map in a window of its own that fills its screen and goes back, and the client's own full screen:
# map-window-seen.sh <name>, in a compositor of its own. Pictures <name>-….png. Needs grim, wtype.
# LAB: the lab's settings, as `{"map":{"style":"land"}}`. ONLY=picture: the last picture alone.
cd "$(dirname "$0")/../../.." || exit 1
out=$(realpath -m "$1"); SECS=90
. platforms/linux/tools/nested.sh
export HYPRLAND_INSTANCE_SIGNATURE="$n" # never the player's
# (A screen of its own, 1920 × 1080: in the inner window, which nobody sees, a full screen gives grim no picture.)
hyprctl -i "$n" output create headless one > /dev/null; sleep 0.3
hyprctl -i "$n" monitors -j | python3 -c "
import json,sys
for m in json.load(sys.stdin):
    if m['name']!='one': print(m['name'])" | while read -r o; do hyprctl -i "$n" output remove "$o" > /dev/null; done; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ monitor = "one" })' > /dev/null
mume=$((port + 1)); mkdir -p "$t/app"
[ -n "$LAB" ] && echo "$LAB" > "$t/app/lab.json"
node tools/lab-mume.ts $mume 90 > "$t/mume.log" & lab=$!
trap 'kill $app $srv $lab 2>/dev/null; kill $inner; rm -rf "$t"' EXIT
for _ in $(seq 100); do grep -q rooms "$t/mume.log" && break; sleep 0.1; done
"$bin" --enter --tcp 127.0.0.1:$mume --dir "$t/app" > "$t/app.log" 2>&1 & app=$!
map=mumecockpit-map client=mumecockpit bad=0
info() { hyprctl -i "$n" clients -j | python3 -c "
import json,sys
for c in json.load(sys.stdin):
    if c['class']=='$1': print($2)" | head -1; }
size() { info "$1" "*c['size']"; }
is() { [ "$2" = "$3" ] && echo "ok   $1 ($3)" || { echo "FAIL $1: $3, not $2"; bad=1; }; }
# The mouse at a place of a window, px from its corner (from its right side when x < 0): mouse <class> x y [down up]
mouse() {
  local p; p=$(info "$1" "'at:%.5f,%.5f' % ((c['at'][0]+($2 if $2>=0 else c['size'][0]+$2))/$W, (c['at'][1]+$3)/$H)"); shift 3
  python3 platforms/linux/tools/keyboard.py se "$p" wait:0.3 "$@"; sleep 1
}
read -r W H < <(hyprctl -i "$n" monitors -j | python3 -c "
import json,sys
m=json.load(sys.stdin)[0]; print(int(m['width']/m['scale']), int(m['height']/m['scale']))")
sleep 2.5; to focus $client
say Gittan; say pw 2

if [ "$ONLY" != picture ]; then
  whole=$(size $client); timeout 5 grim "$out-docked.png"
  # (The docked Map pane's way to a window of its own, and what it says.)
  mouse $client -52 332; timeout 5 grim "$out-own.png"
  mouse $client -555 $((${whole#* } - 22)) click; is "docked, the button at the foot: the client fills its screen" "$W $H" "$(size $client)"
  mouse $client -555 $((H - 22)) click; is "and comes back" "$whole" "$(size $client)"
  say '#fullscreen' 1.2; is "docked: the client fills its screen" "$W $H" "$(size $client)"; timeout 5 grim "$out-client.png"
  say '#fullscreen' 1.2; is "and comes back" "$whole" "$(size $client)"
fi
say '#panes map window' 1.5
if [ "$ONLY" != picture ]; then
  c=$(size $client) m=$(size $map); timeout 5 grim "$out-tiled.png"
  to focus $client; say '#fullscreen' 1.2; is "with the map in a window of its own: the client fills its screen" "$W $H" "$(size $client)"
  is "the map's window keeps its size" "$m" "$(size $map)"
  say '#fullscreen' 1.2; is "and comes back" "$c" "$(size $client)"
  to focus $map; mouse $map 200 300; timeout 5 grim "$out-hover.png"
  se F11; is "F11 in the map's window: it fills its screen" "$W $H" "$(size $map)"; mouse $map 700 300; timeout 5 grim "$out-full.png"
  se Esc; is "Escape: back" "$m" "$(size $map)"
  se F11; se F11; is "F11 twice: back" "$m" "$(size $map)"
  se Alt+m; is "Alt+M does nothing" "$m $c" "$(size $map) $(size $client)"
  mouse $map -56 9; timeout 5 grim "$out-tip.png"
  mouse $map -56 9 down up; is "its button: it fills its screen" "$W $H" "$(size $map)"
  mouse $map -56 9 down up; is "and goes back" "$m" "$(size $map)"
  # The search open: Escape shuts it first.
  se F11; mouse $map 20 40 down up; se i n n; timeout 5 grim "$out-search.png"
  se Esc; is "Escape with the search open: only that goes" "$W $H" "$(size $map)"; se Esc; se Esc; is "then the full screen" "$m" "$(size $map)"
  hyprctl -i "$n" dispatch "hl.dsp.window.fullscreen({ mode = \"maximized\", window = \"address:$(at $map)\" })" > /dev/null; sleep 1; timeout 5 grim "$out-maximised.png"; echo "maximised: $(size $map)"
fi
if [ "$ONLY" = picture ]; then
  for w in w w s e; do se $w Enter; done
  to focus $map; se F11; mouse $map 20 40 down up; se s t a b l e; timeout 5 grim "$out-search.png"; se Enter; sleep 1; timeout 5 grim "$out-way.png"
  mouse $map 1100 480 right; timeout 5 grim "$out-card.png"; se Esc; timeout 5 grim "$out-end.png"
fi
grep -i "panic\|error" "$t/app.log" | head -5
exit $bad
