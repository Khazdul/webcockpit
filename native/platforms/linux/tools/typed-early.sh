#!/bin/bash
# What is typed while the core is busy at a start or a login reaches the game, whole and in order, and a command of the
# client's is never sent to it (core/typed-ahead.ts, input.rs `set_masked`). On hidden workspace 8. APP=... : another build.
cd "$(dirname "$0")/../../.." || exit 1
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
try() {
  printf '%b' "$3" > "$t/steps"
  local got; got=$(SECS=15 platforms/linux/tools/play.sh "$t/steps" "$t/p.png" --enter --cloud none | grep '^< "' | grep -v '"info \|"change width' | tr -d '\n')
  [ "$got" = "$2" ] && echo "ok   $1" || { echo "FAIL $1: $got"; bad=1; }
}
name='wait 2500\ntype Gittan\nkey Enter\nwait 500\n'
end='\nkey Enter\nwait 2500\n'
try 'the mask goes in the middle of a command' '< "Gittan"< "pw"' "${name}hang 900\ntype pw\nkey Enter\nwait 850\ntype #weather off$end"
try 'a command right after the password' '< "Gittan"< "pw"' "${name}hang 900\ntype pw\nkey Enter\nwait 300\ntype #weather off$end"
try 'a word for the game there' '< "Gittan"< "pw"< "look"' "${name}hang 900\ntype pw\nkey Enter\nwait 300\ntype look$end"
try 'all of it before the connection' '< "Gittan"< "pw"< "look"' "hang 2000\nwait 100\ntype Gittan\nkey Enter\ntype pw\nkey Enter\ntype look$end"
exit ${bad:-0}
