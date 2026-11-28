#!/bin/sh
# ./work-24/shoot.sh NN full|some   (run in round3-src/): regenerate, rebuild, shoot variant NN into work-24/NN-*.png
set -e
v=$1; w=work-24; p="$w/page.html?v=$v"
node work-24/gen.mjs >/dev/null; node build.mjs $w/page.html 24 25 26 27 >/dev/null
s() { n=$1; q=$2; shift 2; node shot.mjs "$p&$q" $w "$v-$n" "$@" >/dev/null & }
s default ""; s all "layout=all"; s clear-weather "bg=clear&behind=weather"; s glass-weather "bg=glass&behind=weather"; wait
s border-off "border=off"; s all-red "layout=all&tint=red"; s all-border-off-blue "layout=all&border=off&tint=blue"; s all@2 "layout=all" --scale 2; wait
[ "$2" = full ] || exit 0
s themed-weather "behind=weather"; s glass-black "bg=glass"; s clear-black "bg=clear"; s all-clear-weather "layout=all&bg=clear&behind=weather"; wait
s all-glass-weather-green "layout=all&bg=glass&behind=weather&tint=green"; s all-themed-weather "layout=all&behind=weather"; s red "tint=red"; s blue "tint=blue"; wait
s all-purple "layout=all&tint=purple"; s grips "grips=on"; s all-grips-red "layout=all&grips=on&tint=red"; s all-clear-black "layout=all&bg=clear"; wait
s default@2 "" --scale 2; s all-border-off "layout=all&border=off"; wait
