#!/bin/bash
# A script that hangs (one long search in C, which the instruction budget
# cannot stop) and an app that is killed: at the next start that script is
# off, and only then. Real keys, a compositor of its own. APP=... : another build.
cd "$(dirname "$0")/../../.." || exit 1
SECS=150
. platforms/linux/tools/nested.sh
count() { grep -cxF "< \"$1\"" "$t/server.log"; }
until_sent() { for _ in $(seq 2000); do [ "$(count "$1")" -ge "$2" ] && return 0; sleep 0.002; done; return 1; }
yes() { local what=$1; shift; "$@" && echo "ok   $what" || { echo "FAIL $what"; bad=1; }; }
run() { "$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" >> "$t/app.log" 2>&1 & app=$!; sleep 2.5; say Ole; say x 1.5; }
cut() { kill -9 $app; wait $app 2> /dev/null; sleep 0.3; }
script() { # name, the lines of its code (a sign ends each: Enter after a word takes a completion)
  local name=$1 l; shift
  to focus mumecockpit; say '#scripts' 1.5; to focus mumecockpit-scripts; wtype n; sleep 0.4; wtype "$name" -k Return; sleep 1.2
  to focus mumecockpit-script; wtype -M ctrl -k End -m ctrl
  for l; do wtype -k Return; wtype "$l;"; sleep 0.1; done
  wtype -M ctrl s -m ctrl; sleep 0.6; to window.close mumecockpit-script; to window.close mumecockpit-scripts; to focus mumecockpit
}
# (Said as a command: a script that is on takes it, for one that is off it goes to the game.)
on() { local n; n=$(count "it is on"); say fine 0.8; [ "$(count "it is on")" = $((n + 1)) ]; }
off() { ! on; }
run
script loads 'local a = ("a"):rep(40)' 'local x = a:find(("a?"):rep(40) .. a)'
script trial 'local a = ("a"):rep(40)' 'local p = ("a?"):rep(40) .. a' 'tempAlias("^fine$", function() send("it is on") end)' 'tempAlias("^hang$", function() send("it hangs") hangs() end)' 'function hangs() return a:find(p) end'
say '#script enable trial' 1; yes 'a script runs' on
sleep 0.5; cut; run; yes 'killed between calls, it stays on' on
say hang 0; yes 'it hangs' until_sent 'it hangs' 1; sleep 1; n=$(count fine); say fine 0.5; yes 'and the app with it' [ "$(count fine)$(count 'it is on')" = "${n}2" ]
cut; run; yes 'killed in a long call, it is off' off
say '#script enable trial' 1; yes 'and can be turned on again' on
say hang 0; until_sent 'it hangs' 2; cut; run; yes 'killed as soon as the call has begun, it is off' off
cut; run; yes 'and still off after one more start' off
say '#script enable trial' 1; yes 'on again' on; cut; run; yes 'and stays on' on
say '#script enable loads' 1.5; n=$(count look); say look 0.5; yes 'one hangs when it loads' [ "$(count look)" = "$n" ]
cut; run; say look; yes 'killed then, the next start does not load it' [ "$(count look)" -gt "$n" ]; yes 'and the other script is on' on
[ -n "$bad" ] && { cat "$t/app.log"; cat "$t/server.log"; [ -n "$KEEP" ] && grim "$KEEP"; }
exit ${bad:-0}
