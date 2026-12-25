#!/bin/bash
# No key is lost, and no half of a line sent, while a menu or the map's search opens or closes: all of it is typed in
# one breath, in a window with room for the map and in one without. keys-kept.sh; APP=…: the program.
cd "$(dirname "$0")/.." || exit 1
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT; bad=0
cat > "$t/steps" <<'S'
wait 6000
burst on
type #settings
key Enter
key Escape
type say one
key Enter
key Ctrl+F
type sword
key Escape
type say two
key Enter
type #map inn
key Enter
key Enter
key Enter
type say three
key Enter
burst off
wait 2500
dump
wait 300
S
for size in "1400 860" "800 560"; do
  SIZE=$size TAIL=400 tools/lab-shot.sh "$t/steps" "$t/p.png" > "$t/log" 2>&1
  got=$(grep -oE '^\| .*(say .*|sword.*|You did: .*)$' "$t/log" | grep -v 'change width\|info WC' | sed 's/^| //; s/^o HP:[A-Za-z]*> *//' | tr '\n' ',')
  [ "$got" = "say one,say two,say three," ] && echo "ok   $size" || { echo "FAIL $size: $got"; bad=1; }
done
exit $bad
