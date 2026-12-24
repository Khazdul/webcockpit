#!/bin/bash
# How far the map is behind the hand, in the app itself, its window as large as the screen (3456 × 2160), hidden on
# workspace 8, against tools/lab-mume.ts: drag.sh [style] [seconds] [moves a second]. A drag (the right button's; the left's on the flat map), then the
# wheel. Each line: a second of the drag, pictures in it, ms from the newest movement a picture shows until it is given to the screen.
# APP: another build. ZOOM=-8: so many notches of the wheel first. ENV="disable_throttling=false": the app's environment. PICTURE=file.png: what it drew.
cd "$(dirname "$0")/../.." || exit 1
style=${1:-land} secs=${2:-4} rate=${3:-1000}
name=$(basename "$(git rev-parse --show-toplevel)"); app=${APP:-$HOME/.cache/webcockpit-native-${name#webcockpit-}/release/mumecockpit}
t=$(mktemp -d); trap 'kill $srv 2>/dev/null; rm -rf "$t"' EXIT
port=$((20000 + RANDOM % 20000))
node tools/lab-mume.ts $port 58 > "$t/server.log" & srv=$!
for _ in $(seq 100); do grep -q rooms "$t/server.log" && break; sleep 0.1; done
button=right; [ "$style" = flat ] && button=left
{
  printf 'wait 1200\ntype Gittan\nkey Enter\nwait 300\ntype pw\nkey Enter\nwait 1200\n'
  for p in character group comm; do printf 'type #panes %s off\nkey Enter\nwait 60\n' $p; done
  printf 'drag %s\nwait 300\ntype goto Sign of the Prancing\nkey Enter\nwait %s\n' "${EDGE:-0.7075 0.5 0.1 0.5}" "${WARM:-6500}"
  if [ -n "$ZOOM" ]; then echo 'move 0.5 0.45'; for _ in $(seq "${ZOOM#-}"); do echo "wheel $([ "$ZOOM" -lt 0 ] && echo -3 || echo 3)"; done; echo 'wait 1500'; fi
  printf 'pull %s %s %s\nwait 3000\nnotches 12 60\nwait 2500\nshot %s\n' $button "$secs" "$rate" "$t/p.ppm"
} > "$t/steps"
echo "$style, $rate moves/s; load $(cut -d' ' -f1-2 /proc/loadavg), $(cat /sys/class/power_supply/BAT*/status 2>/dev/null | head -1) $ENV ${ZOOM:+zoom $ZOOM}"
mkdir "$t/app"; echo "{\"map\":{\"style\":\"$style\"}}" > "$t/app/lab.json"
hyprctl dispatch "hl.dsp.exec_cmd(\"env $ENV $app --enter --tcp 127.0.0.1:$port --play $t/steps --dir $t/app > $t/app.log 2>&1\", { workspace = \"8 silent\", float = true, size = \"1728 1080\" })" > /dev/null
for _ in $(seq 550); do sleep 0.1; [ -s "$t/p.ppm" ] && break; done; sleep 0.4
[ -n "$PICTURE" ] && magick "$t/p.ppm" -resize 1728x "$PICTURE"
[ -n "$LOG" ] && cp "$t/app.log" "$LOG"
node -e '
const all = require("fs").readFileSync(process.argv[1], "utf8").split("\n").filter((l) => /^lag [0-9]/.test(l)).map((l) => l.split(" ").slice(1));
const hand = all.filter((x) => x[1] === "hand").map((x) => +x[0]);
const pics = all.filter((x) => x[1] !== "hand").map((x) => x.map(Number));
const q = (v, p) => v.length ? v[Math.min(v.length - 1, Math.floor(v.length * p))].toFixed(0).padStart(5) : "    -";
const say = (what, from, to) => {
  const v = pics.filter((x) => x[0] >= from && x[0] < to), up = (a, b) => a - b;
  const l = v.map((x) => x[1]).filter((x) => x === x).sort(up), gap = v.slice(1).map((x, i) => x[0] - v[i][0]).sort(up);
  console.log(`${what.padEnd(8)}${(v.length * 1000 / (to - from)).toFixed(0).padStart(4)} pictures/s, apart ${q(gap, 0.5)} p95 ${q(gap, 0.95)} most ${q(gap, 1)} | behind ${q(l, 0.5)} p90 ${q(l, 0.9)} most ${q(l, 1)} ms`);
};
const after = (t, end) => { const x = pics.filter((x) => x[0] >= t && x[0] < end && x[1] === x[1]).at(-1); return x ? (x[0] - t).toFixed(0) : 0; };
const [a, b, c, d] = hand;
for (let i = 0; a + i * 1000 < b - 500; i++) say(`${i + 1}. s`, a + i * 1000, a + (i + 1) * 1000);
console.log(`let go: its last movement shows ${after(b, c)} ms after`);
say("wheel", c, d);
console.log(`its last notch shows ${after(d, 1e9)} ms after`);
' "$t/app.log"
