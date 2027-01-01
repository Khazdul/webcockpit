#!/bin/bash
# even.sh <effect> [effect ...]: how evenly the sky's pictures come on the screen in the real app (APP) while that effect of `#weather test` is shown (its number, from 0):
# pictures a second, and ms from one to the next (median, nine of ten, longest), five seconds a row. In a compositor of its own whose screen has 60 a second.
cd "$(dirname "$0")/../.." || exit 1
export APP=${APP:-$HOME/.cache/webcockpit-native-target/release/mumecockpit}
echo "power: $(cat /sys/class/power_supply/BAT*/status 2>/dev/null)"
SECS=$((60 + 40 * $#)) . platforms/linux/tools/nested.sh
hyprctl -i "$n" output create headless seen > /dev/null; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ monitor = "seen" })' > /dev/null
mkdir -p "$t/app"; echo '{"system":"Linux","effects":{}}' > "$t/app/weather-test-linux.json"
"$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" --trace "$t/trace" > /dev/null 2> "$t/app.log" & app=$!; sleep 2
say Ole; say x 1.5; say '#weather test' 1.5
at=0
for e in "$@"; do
  while [ $at -lt "$e" ]; do wtype -k Right; sleep 0.15; at=$((at + 1)); done
  sleep 9; from=$(wc -l < "$t/trace"); sleep 16
  echo "effect $e"
  tail -n +$((from + 1)) "$t/trace" | node -e 'for (const l of require("fs").readFileSync(0, "utf8").trim().split("\n")) { const g = JSON.parse(l).skyGap; if (process.env.ALL) console.log(l); if (g) console.log(`  ${(g.n / 5).toFixed(1).padStart(5)} a second   ${[g.med, g.p90, g.max].map((v) => (v / 1000).toFixed(1)).join(" / ")} ms`); else console.log("  none"); }'
done
sort "$t/app.log" | uniq -c | grep -v 'land was made' | head
