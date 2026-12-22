#!/bin/bash
# The panes' own windows with real keys, in a Hyprland inside a window on
# hidden workspace 8: nothing opens or closes on the owner's desktop.
# (`--play` never shows these windows.) APP=... : another build. Needs wtype and xkbcli.
cd "$(dirname "$0")/.." || exit 1
bin=${APP:-$PWD/app/target/release/mumecockpit} t=$(mktemp -d) run=$XDG_RUNTIME_DIR/hypr port=$((20000 + RANDOM % 20000))
echo 'hl.config({ misc = { disable_hyprland_logo = true, disable_splash_rendering = true }, animations = { enabled = false }, xwayland = { enabled = false } })' > "$t/hyprland.lua"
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
to focus mumecockpit-profile; wtype '#nop half'; sleep 0.2; to window.close mumecockpit-profile; want_edit() { [ -n "$(at mumecockpit-profile)" ] && echo "$2 $1" || { echo "$3 $1"; }; }
want_edit 'text that is not applied keeps its window open' 'ok  ' FAIL
wtype n; sleep 0.8; want_edit 'and No closes it' FAIL 'ok  '
to focus mumecockpit
# wtype numbers a call's keys as they come: Escape, 1, 2, 3 … on the keyboard. So the dead key here is key 1.
got() { grep -qxF "< \"$2\"" "$t/server.log" && echo "ok   $1" || { echo "FAIL $1"; bad=1; }; }
dead() { wtype "$1" -k "$2" "$3" -k Return; sleep 0.8; }
dead q dead_acute o; got 'a dead key that is not bound makes a letter' 'qó'
say '#macro {1} {bound key}'
dead w dead_acute o; got 'a bound dead key runs its macro' 'bound key'; got 'and leaves no accent (acute)' 'wo'
dead r dead_diaeresis o; got 'and leaves no accent (diaeresis)' 'ro'
dead t dead_circumflex o; got 'and leaves no accent (circumflex)' 'to'
wtype y -k dead_acute -k dead_acute o -k Return; sleep 0.8; got 'nor does the same twice' 'yo'
# A Swedish keyboard, keys by their place: AltGr+2 is @, whatever 2 is bound to.
se() { python3 tools/keyboard.py se "$@"; sleep 0.8; }
se Shift+3 m a c r o Space AltGr+7 2 AltGr+0 Space AltGr+7 t w o AltGr+0 Enter
se 2; got 'a bound key runs its macro' two
se a AltGr+2 b Enter; got 'and with AltGr it writes its sign' 'a@b'
[ -n "$bad" ] && cat "$t/server.log"; exit ${bad:-0}
