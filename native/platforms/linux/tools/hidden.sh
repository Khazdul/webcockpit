#!/bin/bash
# Starts a program on hidden workspace 8 of the owner's Hyprland, floating, and
# comes back at once: hidden.sh <WxH, device px> <log> <program> [arguments...]. For ../../../tools/scenes.mjs.
"$(dirname "$0")/../../../tools/measure.sh" wait # (Somebody measures: the card is theirs.)
size=$1 log=$2; shift 2
# (The screen the workspace is on, or comes up on: a second one may have another scale.)
on=$(hyprctl workspaces -j | jq -r --arg w "${WS:-8}" '.[] | select(.name == $w) | .monitor')
scale=$(hyprctl monitors -j | jq --arg on "$on" '([.[] | select(.name == $on)] + [.[] | select(.focused)] + .)[0].scale')
read -r w h < <(awk -v s="$scale" -F x '{ print $1 / s, $2 / s }' <<< "$size")
cmd=$(printf '%q ' "$@")
hyprctl dispatch "hl.dsp.exec_cmd(\"${cmd//\\/\\\\} > $log 2>&1\", { workspace = \"${WS:-8} silent\", float = true, size = \"$w $h\" })" > /dev/null
