#!/bin/bash
# The app ends without the player: a signal, and the compositor going away.
# What was typed last must be on the disk, and the game told goodbye by a
# closed connection. APP=... : another build.
cd "$(dirname "$0")/../../.." || exit 1
. platforms/linux/tools/nested.sh
yes() { local what=$1; shift; "$@" && echo "ok   $what" || { echo "FAIL $what"; bad=1; }; }
gone() { for _ in $(seq 80); do kill -0 $app 2>/dev/null || return 0; sleep 0.1; done; return 1; }
run() { "$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" > "$t/app.log" 2>&1 & app=$!; sleep 2; say Ole; say x 1.5; }
kept() { grep -q "{$1}" "$t/app/profiles/default.tin" && sqlite3 "$t/app/data.sqlite" 'pragma integrity_check; select count(*) from records' | tr '\n' ' ' | grep -q '^ok [1-9]'; }
run; say '#alias {atterm} {say one}' 0; kill -TERM $app
yes 'a signal ends it' gone; yes 'and what is new is saved' kept atterm; wait $app; yes 'in order' [ $? = 0 ]
run; wtype '#alias {atcrash} {say two}' -k Return; kill -9 $inner
yes 'it ends when the compositor does' gone; yes 'and what is new is saved' kept atcrash; yes 'and the log says why' grep -q 'connection ended\|ended by an error' "$t/app/log.txt"
wait $app; echo "     (exit $?)"
[ -n "$bad" ] && cat "$t/app.log"; sed 's/^/     /' "$t/app/log.txt"
exit ${bad:-0}
