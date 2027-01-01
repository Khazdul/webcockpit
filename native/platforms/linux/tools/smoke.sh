#!/bin/bash
# Runs the app against fake-mume.mjs on hidden workspace 8 and keeps its
# picture and Wayland log: smoke.sh <out.png> [app arguments...]
# SKIP=n leaves out the first n lines (the map loads then).
# Without a --tcp argument the app gets the fake server's address.
cd "$(dirname "$0")/../../.." || exit 1
out=$(realpath -m "$1"); shift
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
node tools/fake-mume.mjs 4711 ${SECS:-6} > "$t/server.log" & srv=$!
sleep 0.3
# (The app takes no check without a folder of its own.)
case " $* " in *' --dir '*) ;; *) set -- "$@" --dir "$t/app" ;; esac
hyprctl dispatch "hl.dsp.exec_cmd(\"env WAYLAND_DEBUG=1 $PWD/app/target/release/mumecockpit --tcp 127.0.0.1:4711 --enter --shot $t/p.ppm $* 2> $t/err.log\", { workspace = \"8 silent\" })" > /dev/null
for _ in $(seq 150); do sleep 0.1; [ -s "$t/p.ppm" ] && break; done; sleep 0.2
kill $srv 2>/dev/null
grep -vE '^\[' "$t/err.log" | head -20
node -e '
const fs = require("fs"), q = (a, p) => a.sort((x, y) => x - y)[Math.floor(a.length * p)]?.toFixed(2);
const skip = +(process.env.SKIP ?? 0);
const sent = fs.readFileSync(process.argv[1], "utf8").split("\n").filter((l) => l.startsWith("sent")).map((l) => +l.slice(5)).slice(skip);
const at = [...fs.readFileSync(process.argv[2], "latin1").matchAll(/^\[(\d+):(\d+):(\d+\.\d+)\].*-> wl_surface#\d+\.commit/gm)].map((m) => ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000);
const d = sent.map((t) => at.find((c) => c > t) - t).filter((x) => x < 100);
console.log(`unofficial, hidden window: server write -> commit, n ${d.length} median ${q(d, 0.5)} p90 ${q(d, 0.9)} ms`);' "$t/server.log" "$t/err.log"
echo "commits $(grep -c 'wl_surface#[0-9]*.commit' "$t/err.log")"; grep "^<" "$t/server.log"
[ -s "$t/p.ppm" ] && magick "$t/p.ppm" "$out" && echo "picture $out"
