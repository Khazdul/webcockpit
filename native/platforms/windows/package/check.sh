#!/usr/bin/env bash
# The installer, tried (Git's bash on Windows): check.sh <setup.exe> <out folder>
# Installs for this user, draws a scene with what was installed, installs over a running app, takes it away.
set -euo pipefail
export MSYS2_ARG_CONV_EXCL="*" # (setup.exe's switches are no paths; so every path is turned by hand)
setup=$(realpath "$1"); mkdir -p "$2"; out=$(realpath "$2"); version=$(sed -n 's/.*-\([0-9.]*\)-setup.exe$/\1/p' <<< "$setup"); here=$(cd "$(dirname "$0")" && pwd); native=$(cd "$here/../../.." && pwd)
place="$(cygpath "$LOCALAPPDATA")/Programs/MUME Cockpit"
own="$(cygpath "$APPDATA")/mumecockpit"
kept="$own/kept-by-check"
[ ! -e "$place" ] || { echo "it is installed already: not touched"; exit 2; }
# (What fails leaves nothing in the way of the next check.)
trap 'if [ -e "$place/mumecockpit.exe" ]; then "$place/unins000.exe" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART || true; sleep 10; fi' EXIT
quiet=(/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CURRENTUSER)

"$setup" "${quiet[@]}" "/LOG=$(cygpath -w "$out")\\setup.log"
for f in mumecockpit.exe icon.ico LICENSE.txt LICENSE-ANGLE.txt libraries.txt "assets-$version/fonts" "assets-$version/map" "assets-$version/tokens"; do [ -e "$place/$f" ] || { echo "missing: $f"; exit 1; }; done
[ -e "$(cygpath "$APPDATA")/Microsoft/Windows/Start Menu/Programs/MUME Cockpit.lnk" ] || { echo "no shortcut"; exit 1; }
echo "ok   installed: $(du -sm "$place" | cut -f1) MB from $(du -m "$setup" | cut -f1) MB"

node "$(cygpath -m "$native")/tools/scenes.mjs" --app "$(cygpath -w "$place/mumecockpit.exe")" --out "$(cygpath -w "$out/installed")" --slow 3 start

# Over an app that is open: it is asked to end, saves, and leaves no mark of a bad end.
dir=$(mktemp -d)
"$place/mumecockpit.exe" --dir "$(cygpath -w "$dir")" --tcp 127.0.0.1:9 & app=$!
for _ in $(seq 60); do [ -e "$dir/open" ] && break; sleep 0.5; done
[ -e "$dir/open" ] || { echo "the app did not start"; exit 1; }
sleep 5
"$setup" "${quiet[@]}" "/LOG=$(cygpath -w "$out")\\over.log"
if kill -0 $app 2>/dev/null; then echo "FAIL the app was left open"; exit 1; fi
[ ! -e "$dir/open" ] || { echo "FAIL the app was ended without saving"; cat "$dir"/log* | tail -5; exit 1; }
echo "ok   installed over an app that was open, which saved first"

# Taken away in the middle of a game: the same, though a player who closes the window is asked first.
port=$((20000 + RANDOM % 20000)); dir=$(mktemp -d)
node "$(cygpath -m "$native")/tools/fake-login.mjs" $port 90 & game=$!
"$place/mumecockpit.exe" --dir "$(cygpath -w "$dir")" --tcp 127.0.0.1:$port --enter & app=$!
for _ in $(seq 60); do [ -e "$dir/open" ] && break; sleep 0.5; done
sleep 5
mkdir -p "$own"; touch "$kept"
"$place/unins000.exe" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART
for _ in $(seq 60); do [ -e "$place/mumecockpit.exe" ] || break; sleep 0.5; done
[ ! -e "$place/mumecockpit.exe" ] || { echo "FAIL it is still there"; exit 1; }
[ -e "$kept" ] || { echo "FAIL the player's folder was touched"; exit 1; }
if kill -0 $app 2>/dev/null; then echo "FAIL the app was left open"; exit 1; fi
[ ! -e "$dir/open" ] || { echo "FAIL the app was ended without saving"; exit 1; }
kill $game 2>/dev/null || true
# (The way out takes itself away a moment later, and the next check wants the place empty.)
for _ in $(seq 40); do [ -e "$place" ] || break; sleep 0.5; done
[ ! -e "$place" ] || { echo "FAIL left: $(ls "$place")"; exit 1; }
rm "$kept"; rmdir "$own" 2>/dev/null || true
echo "ok   taken away in the middle of a game, which saved first; the player's own is left"
