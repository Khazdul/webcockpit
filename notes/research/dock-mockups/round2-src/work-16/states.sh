#!/bin/sh
# Every state the brief lists, for variant NN (default 15): ./work-15/states.sh [NN]   (run in round2-src/)
v=${1:-16}; w=work-$v; p="$w/page.html?v=$v"
node build.mjs $w/page.html $v >/dev/null
s() { n=$1; q=$2; shift 2; node shot.mjs "$p&$q" $w "$n" "$@" >/dev/null & }
s default ""; s all "layout=all"; s default@2 "" --scale 2; s all@2 "layout=all" --scale 2; wait
s themed-weather "behind=weather"; s glass-black "bg=glass"; s glass-weather "bg=glass&behind=weather"; s clear-black "bg=clear"; wait
s clear-weather "bg=clear&behind=weather"; s all-clear-weather "layout=all&bg=clear&behind=weather"; s all-glass-weather-blue "layout=all&bg=glass&behind=weather&tint=blue"; s all-themed-weather "layout=all&behind=weather"; wait
s red "tint=red"; s blue "tint=blue"; s all-red "layout=all&tint=red"; s all-blue "layout=all&tint=blue"; wait
s all-green "layout=all&tint=green"; s all-purple "layout=all&tint=purple"; s border-off "border=off"; s all-border-off-orange "layout=all&border=off&tint=orange"; wait
s all-border-off "layout=all&border=off"; s grips "grips=on"; s all-grips-red "layout=all&grips=on&tint=red"; s all-clear-black "layout=all&bg=clear"; wait
s grips@2 "grips=on" --scale 2; s all-red@2 "layout=all&tint=red" --scale 2; wait
