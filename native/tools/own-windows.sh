#!/bin/bash
# The panes' own windows with real keys, in a Hyprland inside a window on
# hidden workspace 8: nothing opens or closes on the owner's desktop.
# (`--play` never shows these windows.) APP=... : another build. Needs wtype and wl-clipboard.
cd "$(dirname "$0")/.." || exit 1
bin=${APP:-$PWD/app/target/release/mumecockpit} t=$(mktemp -d) run=$XDG_RUNTIME_DIR/hypr port=$((20000 + RANDOM % 20000))
echo 'hl.config({ misc = { disable_hyprland_logo = true, disable_splash_rendering = true }, animations = { enabled = false }, xwayland = { enabled = false } }) hl.monitor({ output = "", mode = "preferred", position = "auto", scale = 1 })' > "$t/hyprland.lua"
before=" $(ls "$run" | tr '\n' ' ') " n=
hyprctl dispatch "hl.dsp.exec_cmd(\"env -u HYPRLAND_INSTANCE_SIGNATURE Hyprland --config $t/hyprland.lua > $t/log 2>&1\", { workspace = \"8 silent\" })" > /dev/null
for _ in $(seq 50); do
  sleep 0.1
  for d in $(ls "$run"); do [[ $before == *" $d "* ]] || { [ -s "$run/$d/hyprland.lock" ] && n=$d; }; done
  [ -n "$n" ] && break
done
# Never go on without the inner one: the commands below would reach the owner's.
[ -n "$n" ] && [ "$n" != "$HYPRLAND_INSTANCE_SIGNATURE" ] || { echo "no nested compositor"; exit 1; }
inner=$(head -1 "$run/$n/hyprland.lock"); export WAYLAND_DISPLAY=$(sed -n 2p "$run/$n/hyprland.lock")
sleep 1
node tools/fake-login.mjs $port 60 > "$t/server.log" & srv=$!
trap 'kill $app $srv 2>/dev/null; kill $inner; rm -rf "$t"' EXIT
wins() { hyprctl -i "$n" clients -j | python3 -c "
import json,sys
for c in json.load(sys.stdin):
    if 'mume' in c['class']: print(c['address'], c['class'])"; }
# The mouse at a place of a window (px from its corner): mouse <class> <pointer.py's words, with X Y after `move`>
mouse() {
  local c=$1 x y w h; shift
  read -r x y < <(hyprctl -i "$n" clients -j | python3 -c "
import json,sys
print(*[c for c in json.load(sys.stdin) if c['class']=='$c'][0]['at'])")
  read -r w h < <(hyprctl -i "$n" monitors -j | python3 -c "
import json,sys
m=json.load(sys.stdin)[0]; print(int(m['width']/m['scale']), int(m['height']/m['scale']))")
  local a=(); while [ $# -gt 0 ]; do if [ "$1" = move ]; then a+=(move $((x + $2)) $((y + $3))); shift 3; else a+=("$1"); shift; fi; done
  NESTED=1 python3 tools/pointer.py "$w" "$h" "${a[@]}"; sleep 0.3
}
got() { grep -qxF "< \"$2\"" "$t/server.log" && echo "ok   $1" || { echo "FAIL $1"; bad=1; }; }
same() { [ "$2" = "$3" ] && echo "ok   $1" || { echo "FAIL $1: $2"; bad=1; }; }
at() { wins | awk -v c="$1" '$2==c{print $1}'; }
to() { local a; a=$(at "$2"); case $a in 0x*) hyprctl -i "$n" dispatch "hl.dsp.$1({ window = \"address:$a\" })" > /dev/null; sleep 0.7;; *) echo "FAIL no window $2"; exit 1;; esac; }
say() { wtype "$1"; sleep 0.1; wtype -k Return; sleep "${2:-0.8}"; }
want() { [ "$(wins | grep -c comm)" = "$2" ] && echo "ok   $1" || { echo "FAIL $1"; bad=1; }; }
start() { "$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" > "$t/app.log" 2>&1 & app=$!; sleep 2; }
start; say Ole; say x 1.5
say '#panes comm window'; want 'opens in a window' 1
to focus mumecockpit-comm; say 'typed in the pane'
grep -q '"typed in the pane"' "$t/server.log" && echo 'ok   its keys reach the game' || { echo 'FAIL its keys reach the game'; bad=1; }
to window.close mumecockpit-comm; want 'closing hides it' 0
to focus mumecockpit; say '#panes comm on'; want 'turned on, a window again' 1
say '#panes comm client'; want 'back in the client' 0
say '#panes comm window'; to window.close mumecockpit
kill -0 $app && echo 'ok   asks before it closes' || { echo 'FAIL asks before it closes'; bad=1; }
wtype -k Escape; sleep 0.5; to window.close mumecockpit; wtype -k Return; sleep 1.5
kill -0 $app 2>/dev/null && { echo 'FAIL closes on Enter'; bad=1; } || echo 'ok   closes on Enter'
start; want 'opens again at the next start' 1
to focus mumecockpit; say Ole; say x 1.5
say '#profile edit' 1.5
to focus mumecockpit-profile; wtype e; sleep 0.3; wtype -M ctrl -k Home -m ctrl; wtype '#alias {tst} {from the editor}' -k End -k Return; sleep 0.2; wtype -M ctrl s -m ctrl; sleep 0.8
to focus mumecockpit; say tst
grep -qx '< "from the editor"' "$t/server.log" && echo 'ok   what is applied in the profile editor runs' || { echo 'FAIL what is applied in the profile editor runs'; bad=1; }
# Line 1 of the editor's text is some 80 px down, its first letter some 80 in.
to focus mumecockpit-profile; to window.fullscreen mumecockpit-profile
mouse mumecockpit-profile move 95 82 down up down up; same 'a double click takes a word, for a middle click elsewhere' "$(wl-paste -pn)" alias
mouse mumecockpit-profile move 72 82 down move 72 90 move 72 101 up; wtype -M ctrl c -m ctrl; sleep 0.3
same 'a drag takes the text it goes over, and Ctrl+C copies it' "$(wl-paste -n | head -1 | cut -c1-30)" '#alias {tst} {from the editor}'
wtype -M ctrl -k Home -m ctrl; wtype -k Return -k Up; printf '#alias {mid} {by the middle button}' | wl-copy -p; sleep 0.2
mouse mumecockpit-profile move 72 82 down middle up middle; wtype -M ctrl s -m ctrl; sleep 0.8
to focus mumecockpit; say mid; got 'the middle button pastes in it' 'by the middle button'
to focus mumecockpit-profile; wtype -M ctrl -k End -m ctrl -k Return; for i in $(seq 60); do echo "#nop $i"; done | wl-copy -p; mouse mumecockpit-profile move 72 200 down middle up middle $(printf "wheel -3 %.0s" $(seq 50)) wait 600 move 95 82 down up down up
same 'the wheel goes to the top' "$(wl-paste -pn)" alias
wtype -M ctrl s -m ctrl; to window.fullscreen mumecockpit-profile
wtype '#nop half'; sleep 0.2; to window.close mumecockpit-profile; want_edit() { [ -n "$(at mumecockpit-profile)" ] && echo "$2 $1" || { echo "$3 $1"; }; }
want_edit 'text that is not applied keeps its window open' 'ok  ' FAIL
wtype n; sleep 0.8; want_edit 'and No closes it' FAIL 'ok  '
to focus mumecockpit; say '#scripts' 1.5
to focus mumecockpit-scripts; wtype n; sleep 0.4; wtype trial -k Return; sleep 1.2
to focus mumecockpit-script; wtype -M ctrl -k End -m ctrl -k Return; wtype 'tempAlias("lua", function()' -k Return; wtype 'send("from a script")'; sleep 0.3
wtype -M ctrl s -m ctrl; sleep 0.8
to focus mumecockpit-scripts; wtype -k space; sleep 0.8
to focus mumecockpit; say lua; got 'a script written in the app runs, its blocks closed as one writes' 'from a script'
# (Fullscreen: in a narrow window the line wraps, and Home goes to the start of its row.)
to focus mumecockpit-script; to window.fullscreen mumecockpit-script; wtype -k Home; wtype 'send("and changed") '; sleep 0.2; wtype -M ctrl s -m ctrl; sleep 1; to window.fullscreen mumecockpit-script
to focus mumecockpit; say lua; got 'a script that runs starts again when it is saved' 'and changed'
to focus mumecockpit-script; wtype x; sleep 0.2; to window.close mumecockpit-script
[ -n "$(at mumecockpit-script)" ] && echo 'ok   a script that is not saved keeps its window open' || { echo 'FAIL a script that is not saved keeps its window open'; bad=1; }
wtype n; sleep 0.8; [ -z "$(at mumecockpit-script)" ] && echo 'ok   and No closes it' || { echo 'FAIL and No closes it'; bad=1; }
to focus mumecockpit
# wtype numbers a call's keys as they come: Escape, 1, 2, 3 … on the keyboard. So the dead key here is key 1.
dead() { wtype "$1" -k "$2" "$3" -k Return; sleep 0.8; }
dead q dead_acute o; got 'a dead key that is not bound makes a letter' 'qó'
say '#macro {1} {bound key}'
dead w dead_acute o; got 'a bound dead key runs its macro' 'bound key'; got 'and leaves no accent (acute)' 'wo'
dead r dead_diaeresis o; got 'and leaves no accent (diaeresis)' 'ro'
dead t dead_circumflex o; got 'and leaves no accent (circumflex)' 'to'
wtype y -k dead_acute -k dead_acute o -k Return; sleep 0.8; got 'nor does the same twice' 'yo'
[ -n "$bad" ] && cat "$t/server.log"; exit ${bad:-0}
