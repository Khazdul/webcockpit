#!/bin/bash
# What the weather costs in a window with the keys, without them, and unseen
# (on another workspace), in a Hyprland of its own on hidden workspace 8:
# weather-load.sh ['#weather heavy night'...] (typed first). APP=... : another build.
# Processor: % of one core, by thread. Card: % of its time (what the driver counts for the app). Pictures: commits a second.
# LAB='{"map":{"fog":true}}': the switches (core/lab.ts). OWN='{"device":{"body":false,"balloons":true}}': Character effects and
# Balloons (core/weather-own.ts); with '#weather off' there are only these. WAIT=50: so long before it looks, s.
cd "$(dirname "$0")/../../.." || exit 1
SECS=150 . platforms/linux/tools/nested.sh
# (Its window is hidden, so its screen stands still: a screen without one has a clock of its own.)
hyprctl -i "$n" output create headless seen > /dev/null; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ monitor = "seen" })' > /dev/null
[ -n "$LAB" ] && mkdir -p "$t/app" && echo "$LAB" > "$t/app/lab.json"
[ -n "$OWN" ] && mkdir -p "$t/app" && echo "$OWN" > "$t/app/weather.json"
WAYLAND_DEBUG=1 "$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" > /dev/null 2> "$t/app.log" & app=$!; sleep 2
say Ole; say x 1.5
[ $# -gt 0 ] || set -- '#weather heavy night'
for s in "$@"; do say "$s"; done
sleep ${WAIT:-0}
ticks() { for f in /proc/$app/task/*; do echo "$(cut -d'(' -f2 "$f/stat" | cut -d')' -f1 | tr ' ' _) $(sed 's/.*) //' "$f/stat" | awk '{print $12 + $13}')"; done 2> /dev/null | awk '{n[$1] += $2} END {for (k in n) print k, n[k]}' | sort; }
card() { cat /proc/$app/fdinfo/* 2> /dev/null | awk '/^drm-client-id/ {c = $2} /^drm-engine-render/ {n[c] = $2} END {for (k in n) s += n[k]; printf "%d", s / 1000}'; }
look() {
  sleep 2; local a b g
  kill -0 $app 2> /dev/null || echo 'the app is gone'
  g=$(card)
  ticks > "$t/a"; a=$(grep -c 'commit()' "$t/app.log"); sleep 10; ticks > "$t/b"; b=$(grep -c 'commit()' "$t/app.log"); g=$(($(card) - g))
  join "$t/a" "$t/b" | awk -v w="$1" -v p=$(((b - a))) -v g=$g '{d = ($3 - $2) / 10; s += d; if (d >= 0.3) l = l " " $1 " " d} END {printf "%-14s %5.1f %%, card %4.1f %%, %4.1f pictures a second  (%s )\n", w, s, g / 100000, p / 10, l}'
}
look 'with the keys'
"$bin" --tcp 127.0.0.1:1 --dir "$t/other" > /dev/null 2>&1 & other=$!; sleep 2
hyprctl -i "$n" dispatch "hl.dsp.window.float({})" > /dev/null # (or the first would be half as wide)
look 'without them'
kill $other; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ workspace = 9 })' > /dev/null
look unseen
