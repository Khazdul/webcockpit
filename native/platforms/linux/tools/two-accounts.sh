#!/bin/bash
# Two accounts after each other in one folder, and the first again: each finds
# its own things and none of the other's. Real keys, a compositor of its own, and
# made-up accounts on a local service: `cloud-account.sh <address> make`, then
# `WHO=Testelf cloud-account.sh <address> make` and `... edit`.
# two-accounts.sh [http://127.0.0.1:8797]; APP=... : another build.
cd "$(dirname "$0")/../../.." || exit 1
service=${1:-http://127.0.0.1:8797}
[[ $service == http://127.0.0.1:* ]] || { echo 'a local service only'; exit 1; }
. platforms/linux/tools/nested.sh
trap 'secret-tool clear application mumecockpit service "$service" folder "$t/app"; kill $app $srv 2>/dev/null; kill $inner; rm -rf "$t"' EXIT
# In the game after each start (--enter); the last word sent says whose alias it is.
last() { grep '^< ' "$t/server.log" | tail -1; }
is() { [ "$(last)" = "< \"$2\"" ] && echo "ok   $1" || { echo "FAIL $1: $(last)"; bad=1; }; }
# (In the game neither a log in nor a log out is taken.)
out() { say '#disconnect' 1; say '#logout yes' 5; }
as() { say "#login $1" 0.5; say 'made up for a local test' 6; say Ole; say x 1.5; }
"$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" --cloud "$service" --cloud-write none > "$t/app.log" 2>&1 & app=$!; sleep 2.5
as Testdwarf; say first; is "the first account's alias" 'say from the web'; say later; is 'and none of the other' later
out; say Ole; say x 1.5; say first; is 'logged out: no alias of the account' first
say '#disconnect' 1; as Testelf; say later; is "the second account's alias" 'say from the web'; say first; is "and none of the first's" first
out
as Testdwarf; say first; is 'the first one again' 'say from the web'; say later; is 'and still none of the other' later
[ -n "$bad" ] && cat "$t/app.log" "$t/app/log.txt"
exit ${bad:-0}
