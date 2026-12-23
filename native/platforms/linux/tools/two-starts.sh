#!/bin/bash
# Two starts of the app on one folder, in a compositor of its own. APP=... : another build; KEEP=out.png: the window.
cd "$(dirname "$0")/../../.." || exit 1
. platforms/linux/tools/nested.sh
say_ok() { echo "ok   $1"; }; no() { echo "FAIL $1"; bad=1; }
run() { "$bin" --tcp 127.0.0.1:$port --dir "$t/app" "$@" >> "$t/app.log" 2>&1 & }
taken() { [ -n "$(hyprctl -i "$n" clients | grep 'title: MUME Cockpit is already open')" ]; }
run --enter; app=$!; sleep 2
[ -n "$(at mumecockpit)" ] || { cat "$t/app.log"; echo 'FAIL no app'; exit 1; }
sum=$(cd "$t/app"; sha256sum settings.json profiles/* 2>/dev/null)
run; two=$!; sleep 1.5
taken && say_ok 'a second start says so' || no 'a second start says so'
[ -n "$KEEP" ] && grim "$KEEP"
[ "$(cat /proc/$two/task/*/comm | grep -cx core)" = 0 ] && say_ok 'and starts no core that writes' || no 'and starts no core that writes'
wtype -k Escape; sleep 0.5; kill -0 $two 2>/dev/null && no 'Esc closes it' || say_ok 'Esc closes it'
run --enter; two=$!; sleep 1; kill -9 $app; sleep 2.5
taken && no 'it goes on when the first is gone (a crash)' || say_ok 'it goes on when the first is gone (a crash)'
app=$two; to focus mumecockpit; say Ole; say x 1.2; say 'second one'; got 'and plays' 'second one'
# A log in or out starts the program again in the same process: the lock must not follow it there.
fd=$(find /proc/$app/fd -lname "*/app/lock" -printf %f); f=$(awk '/^flags/{print $2}' /proc/$app/fdinfo/$fd)
(( 8#$f & 8#2000000 )) && say_ok 'the lock goes when the program starts itself again' || no "the lock goes when the program starts itself again ($f)"
kill $app; sleep 0.5
[ "$sum" = "$(cd "$t/app"; sha256sum settings.json profiles/* 2>/dev/null)" ] || no 'the files are as they were'
[ -n "$bad" ] && cat "$t/app.log"; exit ${bad:-0}
