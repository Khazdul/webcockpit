#!/bin/bash
# in-window.sh <from> <count> <ms each> <prefix>: effects number from … of `#weather test` in the real app (APP, a build of this checkout), a picture of each as <prefix>-NNNN.png and what it logged.
# In a compositor of its own on hidden workspace 8: the owner's windows are not touched.
cd "$(dirname "$0")/../.." || exit 1
case $4 in /*) out=$4;; *) out=$OLDPWD/$4;; esac
export APP=${APP:-$HOME/.cache/webcockpit-native-target/release/mumecockpit}
SECS=170 . platforms/linux/tools/nested.sh
mkdir -p "$t/app"; echo '{"system":"Linux","effects":{}}' > "$t/app/weather-test-linux.json"
{ printf 'wait 1500\ntype Test\nkey Enter\nwait 600\ntype x\nkey Enter\nwait 1500\ntype #weather test\nkey Enter\nwait 1500\n'
  for ((i = 0; i < $1; i++)); do echo 'key ArrowRight'; done
  for ((i = 0; i < $2; i++)); do printf "wait $3\nsnap $t/p$((1000 + $1 + i)).ppm\nwait 250\nkey ArrowRight\n"; done
  echo 'wait 300'; echo "shot $t/end.ppm"; } > "$t/steps"
"$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" --play "$t/steps" > "$t/app.log" 2>&1 & app=$!
for _ in $(seq 1600); do sleep 0.1; [ -s "$t/end.ppm" ] && break; kill -0 $app 2>/dev/null || break; done; sleep 0.3
for f in "$t"/p1*.ppm; do magick "$f" "$out-$(basename "$f" .ppm).png"; done
echo "log:"; sort "$t/app.log" | uniq -c | head -20
