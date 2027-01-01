#!/bin/bash
# A long session, sped up, on hidden workspace 8: evening.sh <hours> <speed> <trace.jsonl> [picture.png] [app arguments...]
# LOG=file: a raw run log gives text and pace (tools/fake-evening.mjs). APP=... : another build. WS=n: another workspace.
# DIR=folder: the app's files are kept there (else thrown away).
# The trace has the app's own figures (app/src/trace.rs) and, from outside, `rss` and `gpu` in KiB, `data` in bytes.
# Read it with evening-numbers.mjs.
cd "$(dirname "$0")/../../.." || exit 1
hours=$1 speed=$2 trace=$(realpath -m "$3") pic=$(realpath -m "${4:-/dev/null}"); shift 3; shift
bin=${APP:-$PWD/app/target/release/mumecockpit} t=$(mktemp -d) dir=${DIR:-} port=$((20000 + RANDOM % 20000))
dir=${dir:-$t/app}
real=$(awk "BEGIN{print int($hours * 3600 / $speed)}")
trap 'kill $srv 2>/dev/null; rm -rf "$t"' EXIT
node tools/fake-evening.mjs $port "$hours" "$speed" ${LOG:+"$(realpath "$LOG")"} > "$t/server.log" 2>&1 & srv=$!
for _ in $(seq 50); do sleep 0.2; ss -ltn | grep -q ":$port " && break; done
{ echo 'type Gittan'; echo 'key Enter'; echo 'wait 3000'
  # The player's part: commands, a look back, the mouse over the panes.
  for i in $(seq $((real * 2 / 3))); do
    echo 'type look'; echo 'key Enter'
    case $((i % 20)) in 3) echo 'key PageUp';; 4) echo 'key Escape';; 7) echo 'move 0.95 0.2';; 8) echo 'move 0.95 0.8';; 9) echo 'move 0.4 0.4';; esac
    echo 'wait 1400'
  done
  echo 'wait 3000'; echo "shot $t/p.ppm"; } > "$t/steps"
hyprctl dispatch "hl.dsp.exec_cmd(\"$bin --tcp 127.0.0.1:$port --dir $dir --enter --play $t/steps --speed $speed --trace $trace $* > $t/app.log 2>&1\", { workspace = \"${WS:-8} silent\" })" > /dev/null
pid=; for _ in $(seq 50); do sleep 0.1; pid=$(pgrep -f -- "^$bin --tcp 127.0.0.1:$port ") && break; done
[ -n "$pid" ] || { echo "the app did not start"; cat "$t/app.log"; exit 1; }
: > "$trace.outside"
while kill -0 "$pid" 2>/dev/null; do
  echo "$(awk '/^VmRSS/{r=$2} END{print r+0}' /proc/$pid/status 2>/dev/null) $(cat /proc/$pid/fdinfo/* 2>/dev/null | awk '/^drm-client-id/{c=$2} /^drm-(total|memory)-(vram|system0|gtt|stolen-system0)/&&!(c" "$1 in s){s[c" "$1];g+=$2} END{print g+0}') $(stat -c %s "$dir"/data.sqlite* 2>/dev/null | awk '{s+=$1} END{print s+0}') $(ls /proc/$pid/task | wc -l)" >> "$trace.outside"
  sleep 5
done
cat "$t/server.log"; grep -v '^|' "$t/app.log" | sort | uniq -c | sort -rn | head -20
[ -s "$t/p.ppm" ] && [ "$pic" != /dev/null ] && magick "$t/p.ppm" "$pic" && echo "picture $pic"
node tools/evening-numbers.mjs "$trace"
