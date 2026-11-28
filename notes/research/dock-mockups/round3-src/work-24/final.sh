#!/bin/sh
# ./work-24/final.sh   (run in round3-src/): regenerate 31 and 32, build work-24/final.html, shoot every state
set -e
w=work-24
node work-24/gen.mjs 31 32 >/dev/null; node build.mjs $w/final.html 31 32 >/dev/null
for v in 31 32; do
  p="$w/final.html?v=$v"
  s() { n=$1; q=$2; shift 2; node shot.mjs "$p&$q" $w "$v-$n" "$@" >/dev/null & }
  s default ""; s all "layout=all"; s themed-weather "behind=weather"; s all-themed-weather "layout=all&behind=weather"; wait
  s glass-black "bg=glass"; s all-glass-black "layout=all&bg=glass"; s glass-weather "bg=glass&behind=weather"; s all-glass-weather "layout=all&bg=glass&behind=weather"; wait
  s clear-black "bg=clear"; s all-clear-black "layout=all&bg=clear"; s clear-weather "bg=clear&behind=weather"; s all-clear-weather "layout=all&bg=clear&behind=weather"; wait
  s red "tint=red"; s all-red "layout=all&tint=red"; s blue "tint=blue"; s all-blue "layout=all&tint=blue"; wait
  s green "tint=green"; s all-green "layout=all&tint=green"; s border-off "border=off"; s all-border-off "layout=all&border=off"; wait
  s grips "grips=on"; s all-grips "layout=all&grips=on"; s default@2 "" --scale 2; s all@2 "layout=all" --scale 2; wait
done
