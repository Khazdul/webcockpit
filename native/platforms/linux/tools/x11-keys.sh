#!/bin/bash
# Real keys and a real mouse on X11, with a window manager: APP=<program> tools/x11.sh tools/x11-keys.sh
# (WM=openbox). Needs xdotool, xclip, xprop, xev and setxkbmap.
cd "$(dirname "$0")/../../.." || exit 1
[ "$XDG_SESSION_TYPE" = x11 ] && [ -z "$WAYLAND_DISPLAY" ] || { echo "only in tools/x11.sh"; exit 1; }
t=$(mktemp -d) port=$((20000 + RANDOM % 20000))
node tools/fake-login.mjs $port 60 > "$t/server.log" & srv=$!
trap 'kill $app $srv $keys $other 2> /dev/null; rm -rf "$t"' EXIT
sleep 0.4
"$APP" --enter --tcp 127.0.0.1:$port --dir "$t/app" > "$t/app.log" 2>&1 & app=$!
yes() { local what=$1; shift; "$@" > /dev/null 2>&1 && echo "ok   $what" || { echo "FAIL $what"; bad=1; }; }
got() { grep -qxF "< \"$2\"" "$t/server.log" && echo "ok   $1" || { echo "FAIL $1"; bad=1; }; }
from=$(date +%s%3N)
# (By name: by class the xdotool of Ubuntu 24.04 now and then does not see a window that is there.)
for _ in $(seq 150); do w=$(xdotool search --name '^MUME Cockpit$' 2> /dev/null | head -1); [ -n "$w" ] && break; sleep 0.2; done
yes "a window, after $(($(date +%s%3N) - from)) ms" [ -n "$w" ]
yes 'and that is its class' grep -q '"mumecockpit"' <(xprop -id "$w" WM_CLASS)
[ -n "$w" ] || { xprop -root _NET_CLIENT_LIST; cat "$t/app.log" "$t/app/log.txt"; exit 1; }
sleep 2; xdotool windowfocus --sync "$w" 2> /dev/null; sleep 0.3
# (What X itself gives the window, for a check that fails: "gittan" came once at GitHub. A small letter with
# keycode 8 is a key that xdotool made, and not the app's doing. The layout is said, so that it has no need to.)
setxkbmap us; sleep 0.3; xev -id "$w" -event keyboard -event focus > "$t/x" 2>&1 & keys=$!; sleep 0.5
say() { xdotool type --delay 15 "$1"; xdotool key Return; sleep "${2:-0.7}"; }
say Gittan; got 'typed letters and Enter' Gittan; [ -n "$bad" ] && grep -A3 '^Key\|^Focus' "$t/x" | head -80
kill $keys
say pw 1.2
# (A layout that has them: for others xdotool makes a key with one letter, which X reads as a small one.)
setxkbmap se; sleep 0.3; say 'say Hej ÅÄÖ åäö'; got 'letters past ASCII' 'say Hej ÅÄÖ åäö'
xdotool type 'say '; xdotool key dead_acute e Return; sleep 0.6; got 'a dead key' 'say é'
say '#macro {Ctrl+F5} {score all}'; xdotool key ctrl+F5; sleep 0.5; got 'a key with Ctrl' 'score all'
say '#macro {Numpad8} {north}'; xdotool key KP_8; sleep 0.5; got 'the number pad' north
echo -n 'say pasted' | xclip -i -selection clipboard; xdotool key ctrl+a ctrl+v Return; sleep 0.6; got 'Ctrl+V' 'say pasted'
eval "$(xdotool getwindowgeometry --shell "$w")"
echo -n 'say primary' | xclip -i -selection primary; xdotool key ctrl+a BackSpace; xdotool mousemove $((X + 200)) $((Y + 150)) click 2; sleep 0.4; xdotool key Return; sleep 0.6; got 'the middle button' 'say primary'
xdotool mousemove $((X + 2)) $((Y + HEIGHT - 60)) mousedown 1 mousemove $((X + 260)) $((Y + HEIGHT - 60)) mouseup 1
# (Asked for up to 5 s: one look after 0.4 s was too soon once at GitHub. The time says if it was slow or never came.)
from=$(date +%s%3N) marked=
for _ in $(seq 50); do sleep 0.1; marked=$(timeout 2 xclip -o -selection primary 2> /dev/null); [ -n "$marked" ] && [ "$marked" != 'say primary' ] && break; marked=; done
yes "what is marked is copied, after $(($(date +%s%3N) - from)) ms" [ -n "$marked" ]
# A g that goes down in another window, and is held while the app gets the keys.
xev -name another > /dev/null 2>&1 & other=$!; sleep 0.7
xdotool windowfocus --sync "$(xdotool search --name '^another$' | head -1)"; sleep 0.3; xdotool keydown g
xdotool windowfocus --sync "$w"; sleep 0.3; xdotool keyup g; say 'say mine'; got 'a key held since another window is not typed' 'say mine'; kill $other
say '#panes comm window' 1.5; yes 'a pane in a window of its own' xdotool search --onlyvisible --class '^mumecockpit-comm$'
xdotool windowsize "$w" 1000 700; sleep 1; yes 'another size' kill -0 $app
[ -n "$OUT" ] && import -window root "$OUT" 2> /dev/null
kill $app; wait $app; yes 'asked to end, it ends in order' [ ! -e "$t/app/open" ]
[ -n "$bad" ] && cat "$t/server.log" "$t/app.log" "$t/app/log.txt"
exit ${bad:-0}
