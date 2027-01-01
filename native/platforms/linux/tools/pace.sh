#!/bin/bash
# Unofficial: server write -> the picture with the text handed over, with a moving map and fed panes, in a window on
# hidden workspace 8: pace.sh [app arguments...]. SECS=30, PLAIN=1 (no GMCP), APART=ms (fake-evening.mjs), APP=..., WS=n, SIZE="1716 1056" (as play.sh), SAY='#weather heavy; #weather balloon' (typed first), LAB=json (core/lab.ts, as weather-load.sh).
# The official one, beside powwow: WALK=1 ../notes/research/latency/series-native-p1.sh.
cd "$(dirname "$0")/../../.." || exit 1
bin=${APP:-$PWD/app/target/release/mumecockpit} secs=${SECS:-30} t=$(mktemp -d) port=$((20000 + RANDOM % 20000))
trap 'kill $srv 2>/dev/null; rm -rf "$t"' EXIT
SENT=1 node tools/fake-evening.mjs $port "$(awk "BEGIN{print $secs * 4 / 3600}")" 4 > "$t/server.log" 2>&1 & srv=$!
for _ in $(seq 50); do sleep 0.2; ss -ltn | grep -q ":$port " && break; done
[ -n "$LAB" ] && mkdir -p "$t/app" && echo "$LAB" > "$t/app/lab.json"
printf 'wait 1500\ntype Gittan\nkey Enter\n' > "$t/steps"
[ -n "$SAY" ] && sed 's/ *; */\n/g' <<< "$SAY" | while IFS= read -r say; do printf 'wait 1000\ntype %s\nkey Enter\n' "$say"; done >> "$t/steps"
printf 'wait %s\nshot %s/p.ppm\n' $((secs * 1000 + 500)) "$t" >> "$t/steps"
hyprctl dispatch "hl.dsp.exec_cmd(\"env WAYLAND_DEBUG=1 $bin --tcp 127.0.0.1:$port --dir $t/app --enter --play $t/steps --marks $* 2> $t/err.log > /dev/null\", { workspace = \"${WS:-8} silent\"${SIZE:+, float = true, size = \"$SIZE\"} })" > /dev/null
for _ in $(seq $((secs * 10 + 100))); do sleep 0.1; [ -s "$t/p.ppm" ] && break; done
node tools/pace-numbers.mjs "$t/server.log" "$t/err.log"
