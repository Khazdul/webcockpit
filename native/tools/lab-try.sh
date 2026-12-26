#!/bin/bash
# The lab's build for the owner to try, beside the released app and without touching it:
#   lab-try.sh            to MUME, with a copy of the owner's profiles, settings and runs (taken the first time)
#   lab-try.sh practice   to the stand-in on the real map (tools/lab-mume.ts): goto, walk, sky, tell …
#   lab-try.sh fresh …    takes the copy anew (the lab's own folder of before is kept beside it)
#   lab-try.sh install    only: puts the newest build where the two above start it from
# No account: nothing is read from it or written to it. Its folder: ~/.cache/webcockpit-lab-app.
cd "$(dirname "$0")/.." || exit 1
umask 077
home=$HOME/.cache/webcockpit-lab-app mine=${MINE:-$HOME/.config/mumecockpit} built=$HOME/.cache/webcockpit-native-target/release/mumecockpit
mkdir -p "$home"
runs() { pgrep -f "^$home/mumecockpit" > /dev/null; }
# (A build in use is never replaced: the new one waits as `next` for the start after.)
if [ "$1" = install ]; then cp "$built" "$home/new" && mv "$home/new" "$home/next"; runs && { echo "in use: taken at the next start"; exit; }; fi
[ -e "$home/next" ] && ! runs && mv "$home/next" "$home/mumecockpit"
[ "$1" = install ] && { echo "$home/mumecockpit"; exit; }
[ -x "$home/mumecockpit" ] || { echo "no build: lab-try.sh install"; exit 1; }
[ "$1" = fresh ] && { shift; [ -d "$home/data" ] && mv "$home/data" "$home/data-$(date +%m%d-%H%M%S)"; }
if [ ! -d "$home/data" ]; then
  if pgrep -a mumecockpit | grep -Eqv -- "--(dir|raw|play|help|version)"; then echo "Close the ordinary app once, so that its data can be copied whole."; exit 1; fi
  mkdir -p "$home/data.new"
  for f in profiles settings.json data.sqlite data.sqlite-wal; do [ -e "$mine/$f" ] && cp -r "$mine/$f" "$home/data.new/"; done
  mv "$home/data.new" "$home/data"
fi
to=() data=$home/data
if [ "$1" = practice ]; then
  shift; port=$((20000 + RANDOM % 20000)); node tools/lab-mume.ts $port 86400 > "$home/practice.log" & srv=$!; trap 'kill $srv 2>/dev/null' EXIT
  for _ in $(seq 100); do grep -q rooms "$home/practice.log" && break; sleep 0.1; done
  to=(--tcp "127.0.0.1:$port"); data=$home/practice; mkdir -p "$data"
  [ -e "$data/settings.json" ] || cp -r "$home/data/settings.json" "$home/data/profiles" "$data/"
fi
"$home/mumecockpit" --cloud none --dir "$data" "${to[@]}" "$@"
