#!/bin/bash
# reel.sh <NAME> <film or group/ …>: films of that folder's sky (names: node shots.mjs list; `rain/` is the whole group), in $LAB/<NAME>/out: <film>.mp4, -sheet.jpg (six moments),
# -full.png (one picture in full size), and how even the changes are. Each folder draws one at a time, and two draw at once on the machine: it waits. Name one or two films while working.
LAB=${LAB:-$HOME/.cache/webcockpit-weatherlab}; me=$(cd "$(dirname "$0")" && pwd); D=$LAB/$1; shift; mkdir -p "$D/out"; cd "$D/native" || exit 1
J=$(mktemp "$D/out/.shots-XXXX.json"); node "$me/shots.mjs" "$@" > "$J" || { rm "$J"; exit 1; }
want=$(node -e 'console.log(Object.keys(JSON.parse(require("fs").readFileSync(process.argv[1]))).join(" "))' "$J")
r=tools/.reel-$$.mjs; sed "s/'-crf', '21'/'-crf', '10'/; s/'slow'/'fast'/; s#min(1280,iw)#min(1440,iw)#" tools/sky-sheet.mjs > $r
exec 8> "$D/.lock"; flock 8
while :; do for i in 1 2; do exec 9> "$LAB/.lock$i"; flock -n 9 && break 2; done; sleep 1; done
[ -x tools/measure.sh ] && tools/measure.sh wait # (Not while somebody measures.)
node $r "$J" ../out --over "$me/text.png" | sed 's/ text .*%  *//'; exec 9>&-; rm -f $r "$J"
cd ../out; for w in $want; do ( n=$(ffprobe -v error -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $w.mp4 | tr -d ,)
  ffmpeg -y -loglevel error -i $w.mp4 -vf "select='not(mod(n,$(((n+5)/6))))',scale=960:-1,tile=2x3" -frames:v 1 $w-sheet.jpg; ffmpeg -y -loglevel error -ss 2 -i $w.mp4 -frames:v 1 $w-full.png ) & done; wait
node "$me/measure.mjs" $(for w in $want; do echo $w.mp4; done)
