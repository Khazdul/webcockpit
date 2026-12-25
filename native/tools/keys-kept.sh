#!/bin/bash
# No key is lost, and no half of a line sent, while a menu, a note's card or the map's search opens or closes: all of it is typed in
# one breath, also from window to window, in a window with room for the map and in one without. keys-kept.sh; APP=…: the program.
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
type #map note
key Enter
type trolls at night
key Enter
type say four
key Enter
type mapsearch inn
key Enter
type say after
key Enter
key Escape
type #alias {mi} {mapsearch %1}
key Enter
type say five;mi sword
key Enter
type say after
key Enter
key Escape
type say six
key Enter
type #panes map window
key Enter
over map
key Ctrl+F
type sword
over
type say seven
key Enter
over map
type fish
key Escape
type say eight
key Enter
over
key Ctrl+F
type sword
key Escape
type say nine
key Enter
burst off
until say nine
dump
wait 300
S
# The map answers too late: what was typed since stands in the input line, not sent, until one sends it.
cat > "$t/late" <<'S'
wait 6000
slow 2500
burst on
type #map inn
key Enter
key Enter
key Enter
type say three
key Enter
type say four
key Enter
burst off
until did not answer
wait 1500
type say five
key Enter
until say five
slow 2500
burst on
type #map note
key Enter
type trolls at night
key Enter
burst off
wait 3500
type say six
key Enter
until say six
dump
wait 300
S
try() { # <steps> <size> <what is to stand in the text>
  SIZE=$2 TAIL=400 tools/lab-shot.sh "$t/$1" "$t/p.png" > "$t/log" 2>&1
  got=$(grep -oE '^\| .*(say .*|sword.*|fish.*|trolls.*|mapsearch.*|mi .*|You did: .*|did not answer.*)$' "$t/log" | grep -v 'change width\|info WC\|#alias\|You did: trolls' | sed 's/^| //; s/^o HP:[A-Za-z]*> *//; s/.*did not answer.*/LATE/' | tr '\n' ',')
  [ "$got" = "$3," ] && echo "ok   $1 $2" || { echo "FAIL $1 $2: $got"; bad=1; }
}
for size in "1400 860" "800 560"; do
  try steps "$size" "say one,say two,say three,say four,say five,say six,say seven,say eight,say nine"
  try late "$size" "LATE,say three,say four,say five,LATE,trolls at night,say six"
done
exit $bad
