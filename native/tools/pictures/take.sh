#!/bin/bash
# The README's pictures of the app and its landscapes, into docs/img:
#   APP=<the built app> tools/pictures/take.sh     (from native/, on Hyprland)
# The app walks Bree in lab-mume.ts by day and by night (evening.txt); the
# landscapes are drawn by map3d/look.mjs (maps.json). All of it is made up,
# and no place has its name.
img=$PWD/../docs/img out=$(mktemp -d)
app() { ( # <name> <hour>
  . platforms/linux/tools/nested.sh
  kill "$srv"; DEMO=1 HOUR=$2 node tools/lab-mume.ts "$port" 100 > "$t/server.log" 2>&1 & srv=$!; sleep 2.5
  mkdir -p "$t/app"; echo '{"map":{"names":false}}' > "$t/app/lab.json"
  { cat tools/pictures/evening.txt; echo "shot $t/p.ppm"; } > "$t/steps"
  hyprctl -i "$n" dispatch "hl.dsp.exec_cmd(\"$bin --tcp 127.0.0.1:$port --play $t/steps --enter --dir $t/app > $t/app.log 2>&1\", { float = true, size = \"1600 1000\" })" > /dev/null
  for _ in $(seq 400); do sleep 0.1; [ -s "$t/p.ppm" ] && break; done; sleep 0.3
  magick "$t/p.ppm" -quality 88 "$img/$1.jpg" || tail -5 "$t/app.log"
) }
app app 15:00
app app-night 23:00
node tools/map3d/look.mjs "$out" tools/pictures/maps.json > /dev/null
for p in "$out"/*.png; do magick "$p" -quality 88 "$img/$(basename "$p" .png).jpg"; done
rm -rf "$out"
