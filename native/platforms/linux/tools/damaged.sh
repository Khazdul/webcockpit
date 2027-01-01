#!/bin/bash
# A data file damaged further in, after a run that ended badly: a window says so, and the file stays as it is.
# Real keys, a compositor of its own. APP=... : another build; KEEP=out.png: the window.
cd "$(dirname "$0")/../../.." || exit 1
. platforms/linux/tools/nested.sh
yes() { local what=$1; shift; "$@" && echo "ok   $what" || { echo "FAIL $what"; bad=1; }; }
not() { ! "$@"; }
run() { "$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" >> "$t/app.log" 2>&1 & app=$!; sleep "${1:-2}"; }
told() { hyprctl -i "$n" clients | grep -q 'title: MUME Cockpit cannot read all of its data'; }
alive() { kill -0 $app 2> /dev/null; }
run; say Ole; say x 1.5; yes 'a run leaves its mark' [ -e "$t/app/open" ]; kill -TERM $app; wait $app; yes 'and takes it away at its end' [ ! -e "$t/app/open" ]
run; say Ole; say x 1.5; kill -9 $app; wait $app 2> /dev/null; yes 'a killed one leaves it' [ -e "$t/app/open" ]
run; yes 'a whole file opens all the same' not told; say Ole; say x 1; kill -9 $app; wait $app 2> /dev/null
sqlite3 "$t/app/data.sqlite" 'pragma wal_checkpoint(truncate)' > /dev/null; cp "$t/app/data.sqlite" "$t/whole"
mkdir -p "$t/app/backup/2026-12-01-Ole" "$t/app/backup/2026-12-02-Ole"; echo '{}' | tee "$t/app/backup/2026-12-01-Ole/items.json" > "$t/app/backup/2026-12-02-Ole/items.json"
head -c 40000 /dev/urandom | dd of="$t/app/data.sqlite" bs=8192 seek=1 conv=notrunc 2> /dev/null; sum=$(sha256sum < "$t/app/data.sqlite")
run 2; yes 'a damaged one is told' told; [ -n "$KEEP" ] && grim "$KEEP"
wtype -k Return; sleep 0.6; yes 'Enter looks again' told; wtype -k Escape; sleep 0.5; yes 'Esc closes it' not alive
yes 'and the file is as it was' [ "$sum" = "$(sha256sum < "$t/app/data.sqlite")" ]
run 1.5; wtype o; sleep 1.5; yes 'O starts with it as it is' not told; yes 'by a new start' [ "$(grep -c ' started$' "$t/app/log.txt")" -gt "$(grep -c 'is damaged' "$t/app/log.txt")" ]; kill -9 $app 2> /dev/null; wait $app 2> /dev/null
run 1.5; cp "$t/whole" "$t/app/data.sqlite"; wtype -k Return; sleep 2; yes 'with a whole one in its place it goes on' not told; yes 'and plays' alive; say Ole; say 'x' 1; kill -TERM $app; wait $app
[ -n "$bad" ] && cat "$t/app.log"
exit ${bad:-0}
