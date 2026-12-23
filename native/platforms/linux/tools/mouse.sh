#!/bin/bash
# Marking, pasting, scrolling by a drag, and links, with a real mouse and a
# clipboard that is not the owner's (nested.sh). The browser is a
# stand-in that writes down what it was given. APP=... : another build.
cd "$(dirname "$0")/../../.." || exit 1
. platforms/linux/tools/nested.sh
mkdir "$t/path"; printf '#!/bin/bash\nprintf "%%s\\n" "$#" "$@" >> "%s"\n' "$t/opened" > "$t/path/xdg-open"; chmod +x "$t/path/xdg-open"
PATH="$t/path:$PATH" "$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" > "$t/app.log" 2>&1 & app=$!; sleep 2
# The keyboard goes in first: the app hears of the mouse when both are there.
se Esc; say Ole; say x 1.5; say links; say '#panes comm client'
is() { [ "$2" = "$3" ] && echo "ok   $1" || { echo "FAIL $1: $2, not $3"; bad=1; }; }
size=$(hyprctl -i "$n" clients -j | python3 -c "
import json,sys
w=[c for c in json.load(sys.stdin) if c['class']=='mumecockpit'][0]; print(*w['at'],*w['size'])")
screen=$(hyprctl -i "$n" monitors -j | python3 -c "import json,sys; m=json.load(sys.stdin)[0]; print(m['width']/m['scale'],m['height']/m['scale'])")
export size screen
# A place: characters from the left, rows from the bottom (0 is the input line), in letters of the usual size.
px() { python3 -c "
import os,sys
x,y,w,h=map(float,os.environ['size'].split()); W,H=map(float,os.environ['screen'].split()); cw,ch=10.2,20
print(f'at:{(x+(float(sys.argv[1])+.5)*cw)/W:.4f},{(y+h-(float(sys.argv[2])+.5)*ch)/H:.4f}')" "$1" "$2"; }
se "$(px 10 3)" wait:0.3
se "$(px 10 3)" click; is 'a click opens the link, as one argument' "$(cat "$t/opened" 2>/dev/null | tr '\n' ' ')" '1 https://mume.org/news?a=1&b=2 '
se "$(px 34 3)" click; is 'and not a file' "$(wc -l < "$t/opened")" 2
se "$(px 4.6 3)" down wait:0.1 "$(px 18.9 3)" wait:0.1 up
is 'a drag over it copies' "$(wl-paste -n)" 'the news of the'
is 'to the middle button too' "$(wl-paste -n --primary)" 'the news of the'
is 'and opens nothing' "$(wc -l < "$t/opened")" 2
printf 'one\ntwo\n' | wl-copy; wtype -M ctrl v -m ctrl; sleep 0.3; wtype -k Return; sleep 0.8
got 'a paste of two lines is joined' 'one two'
printf 'three\r\nfour' | wl-copy --primary; se "$(px 5 5)" middle; wtype -k Return; sleep 0.8; got 'and by the middle button' 'three four'
wtype 'half a line'; wtype -k Up -k Down -k Return; sleep 0.8; got 'the line being written comes back' 'half a line'
se "$(px 5 8)" down wait:0.1 at:0.02,0 wait:1.5 up;
rows=$(wl-paste -n | wc -l); [ "$rows" -gt "60" ] && echo "ok   a drag held at the edge scrolls ($rows lines)" || { echo "FAIL a drag held at the edge scrolls ($rows lines)"; bad=1; }
exit ${bad:-0}
