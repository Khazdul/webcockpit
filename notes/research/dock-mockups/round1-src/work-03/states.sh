#!/bin/sh
# usage: states.sh NN  : every state the brief lists
cd "$(dirname "$0")/.." || exit 1
NN=$1; g=work-03/go.sh
$g $NN default "" ; $g $NN all "&layout=all"
$g $NN red "&tint=red"; $g $NN blue "&tint=blue"; $g $NN all-red "&layout=all&tint=red"; $g $NN all-green "&layout=all&tint=green"
$g $NN border-off "&border=off"; $g $NN all-border-off-orange "&layout=all&border=off&tint=orange"
$g $NN clear-black "&clear=on"; $g $NN clear-weather "&clear=on&behind=weather"; $g $NN all-clear-weather "&layout=all&clear=on&behind=weather"
$g $NN glass-weather-blue "&behind=weather&tint=blue"; $g $NN all-glass-weather "&layout=all&behind=weather"
$g $NN accent "&accent=on"; $g $NN grips "&grips=on"; $g $NN all-grips-accent-purple "&layout=all&grips=on&accent=on&tint=purple"
$g $NN default@2 "" 2; $g $NN all@2 "&layout=all" 2; $g $NN all-blue-weather@2 "&layout=all&tint=blue&behind=weather" 2; $g $NN grips-accent@2 "&grips=on&accent=on" 2
