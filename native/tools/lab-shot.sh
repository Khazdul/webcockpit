#!/bin/bash
# A picture of the app on the real map (tools/lab-mume.ts), hidden on workspace 8:
# lab-shot.sh <steps> <out.png> [app arguments...]. <steps>: what app/src/play.rs reads, from after the
# login; `-`: from stdin. LAB='{"map":{"style":"land"}}': the switches (core/lab.ts). SIZE="1716 1056". APP=…: the program.
# TAIL=200: so many lines of the app's own words. DIR=folder: the app's folder, kept (else a new one each time).
# READ=1: the text says `The map is read.`, for `until`. FIRST="slow 9000": a step before the login.
# Several pictures: each `snap name` in the steps is kept as name.png beside <out.png>.
cd "$(dirname "$0")/.." || exit 1
tools/measure.sh wait
steps=$1 out=$(realpath -m "$2"); shift 2
t=$(mktemp -d); trap 'kill $srv 2>/dev/null; rm -rf "$t"' EXIT
port=$((20000 + RANDOM % 20000)); dir=${DIR:-$t/app}; mkdir -p "$dir"
[ -n "$LAB" ] && echo "$LAB" > "$dir/lab.json"
[ -n "$READ" ] && echo 1 > "$dir/check-map.txt"
[ -n "$OWN" ] && echo "$OWN" > "$dir/weather.json" # (core/weather-own.ts)
node tools/lab-mume.ts $port ${SECS:-60} > "$t/server.log" & srv=$!
for _ in $(seq 100); do grep -q rooms "$t/server.log" && break; sleep 0.1; done
{ echo "${FIRST:-wait 0}"; printf 'wait 1200\ntype Gittan\nkey Enter\nwait 300\ntype pw\nkey Enter\nwait 1500\n'; sed "s|^snap \(.*\)|snap $t/\1.ppm|" "$steps"; echo "shot $t/p.ppm"; } > "$t/steps"
name=$(basename "$(git rev-parse --show-toplevel)"); app=${APP:-$HOME/.cache/webcockpit-native-${name#webcockpit-}/release/mumecockpit}
hyprctl dispatch "hl.dsp.exec_cmd(\"$app --enter --tcp 127.0.0.1:$port --play $t/steps --dir $dir $* > $t/app.log 2>&1\", { workspace = \"${WS:-8} silent\", float = true, size = \"${SIZE:-1400 860}\" })" > /dev/null
for _ in $(seq $((${SECS:-60} * 10))); do sleep 0.1; [ -s "$t/p.ppm" ] && break; done; sleep 0.3
tail -${TAIL:-${LOG:-30}} "$t/app.log"
for f in "$t"/*.ppm; do n=$(basename "$f" .ppm); [ "$n" != p ] && [ -s "$f" ] && magick "$f" "$(dirname "$out")/$n.png"; done
[ -s "$t/p.ppm" ] && magick "$t/p.ppm" "$out" && echo "picture $out" || { echo "no picture"; cat "$t/server.log"; exit 1; }
