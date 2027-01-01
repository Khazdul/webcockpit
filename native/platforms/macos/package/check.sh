#!/bin/bash
# The .dmg, tried on a Mac nobody sits at: check.sh <the .dmg> <folder for pictures>
# The app out of it, signed and whole, draws a scene; the ways it is asked to end; two
# starts on one folder, of which the second takes the first one's place.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); native=$(cd "$here/../../.." && pwd)
mkdir -p "$2"; out=$(cd "$2" && pwd); t=$(mktemp -d); bad=0
unset ANGLE_DIR
yes() { local what=$1; shift; if "$@"; then echo "ok   $what"; else echo "FAIL $what"; bad=1; fi; }
hdiutil attach -quiet -nobrowse -readonly -mountpoint "$t/disk" "$1" || exit 1
cp -R "$t/disk/MUME Cockpit.app" "$t/"; hdiutil detach -quiet "$t/disk"
app="$t/MUME Cockpit.app"; bin="$app/Contents/MacOS/mumecockpit"
trap 'pkill -f "$t/MUME Cockpit.app"; rm -rf "$t"' EXIT
du -sm "$app" "$1" | cut -f1 | xargs echo "MB, the app and the .dmg:"
yes 'signed, and nothing changed since' codesign --verify --deep --strict "$app"
codesign -d -r- "$app" 2>&1 | grep designated
node "$native/tools/scenes.mjs" --app "$bin" --out "$out/packed" --slow 3 start || bad=1

swiftc -o "$t/quit" "$here/../tools/quit.swift" || bad=1
n=0; last=
begin() { # as from the Finder; `dir` and `pid` are set
  open -n "$app" --args --dir "$1" --tcp 127.0.0.1:9 --size 1000x640@1
  for _ in $(seq 60); do sleep 0.5; pid=$(pgrep -nf "$t/MUME Cockpit.app.*--dir $1"); [ -n "$pid" ] && [ "$pid" != "$last" ] && last=$pid && return 0; done
  echo "FAIL it did not start"; bad=1; return 1
}
open_in() { for _ in $(seq 40); do [ -e "$1/open" ] && return 0; sleep 0.5; done; return 1; }
gone() { for _ in $(seq 60); do kill -0 "$pid" 2>/dev/null || return 0; sleep 0.25; done; return 1; }
ended_well() { [ ! -e "$1/open" ]; }
ways() { # name, command...
  local d="$t/dir-$((n += 1))" what=$1; shift
  begin "$d" && yes "$what: the app is up" open_in "$d"; sleep 3
  [ $n = 1 ] && screencapture -x "$out/desktop.png"
  "$@" "$pid"
  yes "$what: it ends" gone; yes "$what: and has saved" ended_well "$d"
  [ $bad = 0 ] || sed 's/^/     /' "$d"/log.txt
  kill -9 "$pid" 2>/dev/null
}
ways 'a signal' kill -TERM
ways 'Quit from the Dock' "$t/quit" plain
ways 'a logout' "$t/quit" logout

d="$t/two"; begin "$d"; one=$pid; open_in "$d"; sleep 2
begin "$d"; two=$pid; sleep 4
yes 'a second start is another program' [ "$one" != "$two" ]
screencapture -x "$out/two.png"
kill -9 "$one"; sleep 8
yes 'it goes on when the first is gone' kill -0 "$two"
yes 'as the client: it has the folder' open_in "$d"
screencapture -x "$out/two-after.png"
pid=$two; kill -TERM "$two"; yes 'and ends in order' gone; yes 'and has saved' ended_well "$d"
[ $bad = 0 ] || sed 's/^/     /' "$d/log.txt"
exit $bad
