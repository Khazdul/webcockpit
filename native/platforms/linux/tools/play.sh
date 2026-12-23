#!/bin/bash
# Plays a --play file against fake-login.mjs on hidden workspace 8:
# (WS=n: another one; SIZE="1716 1056": floating, that big) play.sh <steps> <out.png> [app arguments...]. Prints what the server got.
cd "$(dirname "$0")/../../.." || exit 1
steps=$(realpath "$1") out=$(realpath -m "$2"); shift 2
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
port=$((20000 + RANDOM % 20000))
node tools/fake-login.mjs $port ${SECS:-20} > "$t/server.log" & srv=$!
sleep 0.3
{ cat "$steps"; echo "shot $t/p.ppm"; } > "$t/steps"
# (The app takes no check without a folder of its own.)
case " $* " in *' --dir '*) ;; *) set -- "$@" --dir "$t/app" ;; esac
hyprctl dispatch "hl.dsp.exec_cmd(\"${APP:-$PWD/app/target/release/mumecockpit} --tcp 127.0.0.1:$port --play $t/steps $* > $t/app.log 2>&1\", { workspace = \"${WS:-8} silent\"${SIZE:+, float = true, size = \"$SIZE\"} })" > /dev/null
for _ in $(seq $((${SECS:-20} * 10))); do sleep 0.1; [ -s "$t/p.ppm" ] && break; done; sleep 0.2
kill $srv 2>/dev/null
cat "$t/server.log" "$t/app.log"
[ -s "$t/p.ppm" ] && magick "$t/p.ppm" "$out" && echo "picture $out"
for p in "$t"/p.ppm.*; do [ -s "$p" ] && magick "ppm:$p" "${out%.png}-${p##*.}.png" && echo "picture ${out%.png}-${p##*.}.png"; done
true
