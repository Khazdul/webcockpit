#!/bin/bash
# No key is lost, and no half of a line sent, while a menu, a note's card or the map's search opens or closes: all of it is typed in
# one breath, also from window to window, in a window with room for the map and in one without. Then what happens when the map
# answers too late, or the core hangs. keys-kept.sh [case ...]; APP=...: the program.
cd "$(dirname "$0")/.." || exit 1
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT; bad=0; only=" $* "
sizes=("1400 860" "800 560")
# (`800: click …`: a step for the window of that width alone.)
try() { # <case> <what is to stand in the text>; the steps from stdin
  { echo 'until HP:Fine'; [ -n "$FIRST" ] || echo 'until The map is read'; cat; printf 'dump\nwait 300\n'; } > "$t/$1"
  [ "$only" = "  " ] || [[ $only = *" $1 "* ]] || return
  for size in "${sizes[@]}"; do
    sed "s/^${size% *}: //; /^[0-9]*: /d" "$t/$1" > "$t/now"
    READ=1 SIZE=$size TAIL=400 tools/lab-shot.sh "$t/now" "$t/p.png" > "$t/log" 2>&1
    got=$(grep -aoE '^\| .*(say .*|sword.*|fish.*|hidden.*|for map.*|more|trolls.*|mapsearch.*|mi .*|You did: .*|did not answer.*|busy for too.*|Not sent yet.*)$' "$t/log" | grep -v 'change width\|info WC\|#alias\|You did: \(trolls\|for\|more\)' |
      sed 's/^| //; s/^o HP:[A-Za-z]*> *//; s/.*did not answer.*/LATE/; s/.*busy for too.*/BUSY/; s/.*Not sent yet.*/MARKED/' | tr '\n' ',')
    [ "$got" = "$2," ] && echo "ok   $1 $size" || { echo "FAIL $1 $size: $got"; bad=1; }
  done
}

try steps "say one,say two,say three,say four,say five,say six,say seven,say eight,say nine" <<'S'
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
S
# The map answers too late: what was typed since stands in the input line. Enter marks it, the next sends it, and one more does not again.
# The room's box is open: every key is the game's, and Escape takes the box alone.
try box "say one,say two,say three,say four" <<'S'
burst on
type #map note
key Enter
type trolls at night
key Enter
type say one
key Enter
type say t
key Escape
type wo
key Enter
wait 300
type #map note
key Enter
type more trolls
key Escape
type say th
key Escape
type ree
key Enter
type say four
key Enter
burst off
until say four
key Escape
S

# One is led away in the midst of a note: its room leaves the picture, and the box stays till the note is done.
try led "say after" <<'S'
type #alias {far} {#delay {1.4} {goto #10860}}
key Enter
type far
key Enter
type #map note
key Enter
wait 400
type a
wait 500
type b
wait 500
type c
wait 500
type d
wait 500
type e
wait 500
type f
wait 500
type g
wait 500
type h
wait 500
type i
wait 500
type j
wait 500
type k
wait 500
type l
wait 500
key Enter
wait 300
type say after
key Enter
until say after
S

# The same when the pane is shut under it.
try shut "say after" <<'S'
type #alias {off} {#delay {1} {#panes map off}}
key Enter
type off
key Enter
type #map note
key Enter
wait 500
type hidden
wait 1200
type  words
key Enter
wait 300
type say after
key Enter
until say after
S
# A menu on a macro's key, opened and closed over a field that one writes in: the field goes on, whichever it is.
LAB='{"map":{"style":"flat"}}' try menu "tell group say in Comm,say one,say after" <<'S'
type #macro {F5} {#settings}
key Enter
type #map note
key Enter
wait 400
type say no
key F5
wait 700
key Escape
wait 400
type te
key Enter
wait 300
key Escape
key Ctrl+F
wait 400
type fish say
key F5
wait 700
key Escape
wait 400
type er
key Escape
wait 300
800: type tell group say in Comm
1400: click 0.70 0.80
1400: wait 400
1400: click 0.89 0.963
1400: wait 200
1400: type say in
1400: key F5
1400: wait 700
1400: key Escape
1400: wait 400
1400: type  Comm
key Enter
wait 300
1400: click 0.3 0.7
type say one
key Enter
type #map note
key Enter
type say half
key F5
key Escape
type  of it
key Enter
type say after
key Enter
until say after
S

# A press in the menu is not one beside the box.
LAB='{"map":{"style":"flat"}}' try inmenu "say after" <<'S'
type #macro {F5} {#settings}
key Enter
type #map note
key Enter
wait 400
type say half
key F5
wait 700
1400: click 0.446 0.198
800: click 0.5 0.6
wait 200
key Escape
wait 400
type  a note
key Enter
wait 300
type say after
key Enter
until say after
S

# The map cannot be shown: it is not read yet, or the window is too small. What is typed for it is not sent.
early() {
  try $1 "MARKED,say half,say after" <<'S'
burst on
type #map note
key Enter
type say half
key Enter
burst off
wait 600
key Enter
key Enter
wait 300
type say after
key Enter
until say after
S
}
FIRST="slow 30000" early unread
sizes=("420 300"); early small
sizes=("1400 860" "800 560")

# A press on the box's own button (its pin) in the midst of a note, and on the pin's shape.
LAB='{"map":{"style":"flat"}}' try pin "say after" <<'S'
type #map note
key Enter
wait 400
type say half
800: click 0.347 0.913
1400: click 0.578 0.819
wait 500
type  a note
key Enter
wait 300
type say after
key Enter
until say after
S


try late "LATE,MARKED,say three,say four,say five,LATE,MARKED,trolls at night,say six" <<'S'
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
until Not sent yet
key Enter
until say five
key Enter
key Enter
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
wait 300
key Enter
until say six
wait 500
S
# A note, half of it typed when the card is given up: it never goes to the game, and what is typed next goes alone.
try note "LATE,MARKED,say after" <<'S'
slow 2500
type #map note
key Enter
type trolls at
until did not answer
type  night
key Enter
type say after
key Enter
until You did
wait 500
S
# The same with all of it typed after, and Enter held down.
try blind "LATE,MARKED,say after" <<'S'
slow 2500
type #map note
key Enter
until did not answer
type trolls at night
key Enter
held on
key Enter
key Enter
held off
type say after
key Enter
wait 500
S
# Nothing typed for five seconds: the next line is a command like any other.
try later "LATE,say one" <<'S'
slow 2500
type #map note
key Enter
until did not answer
wait 5300
type say one
key Enter
wait 500
S
# Nothing typed and no note: the next line is a command like any other, at once.
try bare "LATE,say flee,say flee,say look" <<'S'
slow 2500
burst on
type #map inn
key Enter
key Enter
burst off
until did not answer
type say flee
key Enter
wait 500
key Enter
wait 300
type say look
key Enter
wait 500
S
# The kept lines deleted: so is the one after.
try emptied "LATE,say flee,say look" <<'S'
slow 2500
burst on
type #map inn
key Enter
key Enter
type say a
key Enter
burst off
until did not answer
wait 500
key Ctrl+A
key Delete
type say flee
key Enter
wait 300
type say look
key Enter
wait 500
S
# Typed in two windows: two lines.
try windows "LATE,MARKED,for map,say client,more" <<'S'
type #panes map window
key Enter
wait 2500
slow 2500
burst on
over map
key Ctrl+F
type sword
key Enter
type for map
over
type say client
over map
type more
over
burst off
until did not answer
key Enter
key Enter
wait 1500
S
# A search typed after kept lines opens, and they stay as they are; so does one after another command.
try search "LATE,MARKED,say six,say seven,say eight" <<'S'
slow 2500
burst on
type #map inn
key Enter
key Enter
type say three
key Enter
burst off
until did not answer
wait 1500
burst on
type #map smith
key Enter
type hidden
key Escape
burst off
wait 500
key Enter
wait 200
type say six
key Enter
wait 500
burst on
type say seven;#map smith
key Enter
type hidden
key Escape
type say eight
key Enter
burst off
until say eight
wait 500
S
# The core hangs, then opens the search: the keys stay in the input line.
try hang "BUSY,MARKED,hidden words,say on,You did: hidden words,say after" <<'S'
hang 5000
burst on
type mapsearch fish
key Enter
type hidden words
key Enter
burst off
wait 6500
type say on
key Enter
key Enter
wait 500
type say after
key Enter
until say after
wait 500
S
# "Not saved, close anyway?": no answer from an Enter that was on its way, nor from one held down.
try held "say one,say two" <<'S'
type say one
key Enter
burst on
unsaved
key Enter
held on
burst off
key Enter
wait 600
key Enter
key Enter
held off
key Escape
type say two
key Enter
until say two
S
# An alias that begins with anything opens the search too.
try pattern "say one" <<'S'
type #alias {%1 inn} {mapsearch inn}
key Enter
wait 300
burst on
type find inn
key Enter
type hidden
key Escape
type say one
key Enter
burst off
until say one
wait 500
S
exit $bad
