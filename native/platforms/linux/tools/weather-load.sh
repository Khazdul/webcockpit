#!/bin/bash
# What the weather costs in a window with the keys, without them, and unseen
# (on another workspace), in a Hyprland of its own on hidden workspace 8:
# weather-load.sh ['#weather heavy night'...] (typed first). APP=... : another build.
# Processor: % of one core, by thread. Pictures: commits a second.
cd "$(dirname "$0")/../../.." || exit 1
SECS=150 . platforms/linux/tools/nested.sh
# (Its window is hidden, so its screen stands still: a screen without one has a clock of its own.)
hyprctl -i "$n" output create headless seen > /dev/null; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ monitor = "seen" })' > /dev/null
WAYLAND_DEBUG=1 "$bin" --enter --tcp 127.0.0.1:$port --dir "$t/app" > /dev/null 2> "$t/app.log" & app=$!; sleep 2
say Ole; say x 1.5
[ $# -gt 0 ] || set -- '#weather heavy night'
for s in "$@"; do say "$s"; done
ticks() { for f in /proc/$app/task/*; do echo "$(cut -d'(' -f2 "$f/stat" | cut -d')' -f1 | tr ' ' _) $(sed 's/.*) //' "$f/stat" | awk '{print $12 + $13}')"; done 2> /dev/null | awk '{n[$1] += $2} END {for (k in n) print k, n[k]}' | sort; }
look() {
  sleep 2; local a b
  ticks > "$t/a"; a=$(grep -c 'commit()' "$t/app.log"); sleep 10; ticks > "$t/b"; b=$(grep -c 'commit()' "$t/app.log")
  join "$t/a" "$t/b" | awk -v w="$1" -v p=$(((b - a))) '{d = ($3 - $2) / 10; s += d; if (d >= 0.3) l = l " " $1 " " d} END {printf "%-14s %5.1f %%, %4.1f pictures a second  (%s )\n", w, s, p / 10, l}'
}
look 'with the keys'
"$bin" --tcp 127.0.0.1:1 --dir "$t/other" > /dev/null 2>&1 & other=$!; sleep 2
hyprctl -i "$n" dispatch "hl.dsp.window.float({})" > /dev/null # (or the first would be half as wide)
look 'without them'
kill $other; sleep 0.5
hyprctl -i "$n" dispatch 'hl.dsp.focus({ workspace = 9 })' > /dev/null
look unseen
