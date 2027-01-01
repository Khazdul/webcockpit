#!/bin/bash
# new.sh <NAME …>: a folder for each direction, a copy of the sky's code as it is in this checkout, in $LAB (~/.cache/webcockpit-weatherlab).
# An agent changes its own folder and nothing else. FROM=<name>: a copy of that direction's folder instead, without its films.
LAB=${LAB:-$HOME/.cache/webcockpit-weatherlab}; root=$(cd "$(dirname "$0")/../../.." && pwd); mkdir -p "$LAB"
for n in "$@"; do
  d=$LAB/$n; [ -e "$d" ] && { echo "$d is there already"; exit 1; }
  mkdir -p "$d/native/app"
  if [ -n "$FROM" ]; then rsync -a --exclude /out "$LAB/$FROM/" "$d/"; else
    rsync -a "$root"/{src,shared,public,package.json,tsconfig.json} "$d/"; rsync -a "$root"/native/{core,tools} "$d/native/"; rsync -a "$root/native/app/src" "$d/native/app/"
    ln -s "$(realpath "$root/node_modules")" "$d/node_modules"
  fi
  echo "$d"
done
