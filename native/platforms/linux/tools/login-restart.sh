#!/bin/bash
# The app starts itself again at a log in and a log out, and must get its
# folder's lock back at once: real keys, a compositor of its own, a made-up
# account (tools/cloud-account.sh <address> make) on a local service.
# login-restart.sh http://127.0.0.1:<port>; APP=... : another build.
cd "$(dirname "$0")/../../.." || exit 1
service=$1
[[ $service == http://127.0.0.1:* ]] || { echo 'give the address of a local service: login-restart.sh http://127.0.0.1:<port>'; exit 1; }
. platforms/linux/tools/nested.sh
trap 'secret-tool clear application mumecockpit service "$service" folder "$t/app"; kill $app $srv 2>/dev/null; kill $inner; rm -rf "$t"' EXIT
yes() { local what=$1; shift; "$@" && echo "ok   $what" || { echo "FAIL $what"; bad=1; }; }
begun() { [ "$(grep -c ' started$' "$t/app/log.txt")" = "$1" ]; }
one() { [ "$(wins | wc -l)" = 1 ] && [ -z "$(hyprctl -i "$n" clients | grep 'title: MUME Cockpit is already open')" ]; }
"$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" --cloud "$service" --cloud-write none > "$t/app.log" 2>&1 & app=$!; sleep 2.5
yes 'one start' begun 1
say '#login Testdwarf' 0.5; say 'made up for a local test' 7
yes 'the log in started it again' begun 2; yes 'as the same process' kill -0 $app; yes 'with its own window, not the one that waits' one
say '#logout yes' 6
yes 'the log out started it again' begun 3; yes 'as the same process still' kill -0 $app; yes 'with its own window again' one
[ -n "$bad" ] && { cat "$t/app.log" "$t/app/log.txt"; [ -n "$KEEP" ] && grim "$KEEP"; }
exit ${bad:-0}
