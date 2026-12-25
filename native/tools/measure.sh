#!/bin/bash
# Measures alone: measure.sh <who> <command...>. Waits for another's measuring and for pictures being
# drawn, holds the mark while the command runs and takes away only its own. look.mjs and lab-shot.sh wait
# for the mark by themselves. A mark older than ten minutes is a dead one. `measure.sh wait`: only waits.
mark=/tmp/webcockpit-lab-measuring
old() { [ -e $mark ] && [ $(($(date +%s) - $(stat -c %Y $mark 2>/dev/null || date +%s))) -gt 600 ]; }
if [ "$1" = wait ]; then
  [ -n "$LAB_MEASURING" ] && exit 0
  while [ -e $mark ] && ! old; do sleep 1; done; exit 0
fi
me="$1 $$"; shift
until (set -C; echo "$me" > $mark) 2>/dev/null; do old && [ "$(cat $mark)" != "$me" ] && mv $mark "$mark.dead.$$" 2>/dev/null && rm -f "$mark.dead.$$"; sleep 1; done
trap '[ "$(cat $mark 2>/dev/null)" = "$me" ] && rm -f $mark' EXIT
trap 'exit 130' INT TERM
busy() { for p in $(pgrep -f 'node .*(look|scenes)\.mjs|webcockpit-native[^ ]*/mumecockpit .*--play'); do case "$(cat /proc/$p/comm 2>/dev/null)" in zsh|bash|sh|timeout|'') continue;; esac; pgrep -P "$p" -f 'measure.sh wait' > /dev/null || return 0; done; return 1; } # (Who waits for us is not busy.)
for _ in $(seq 300); do busy || break; sleep 1; done
touch $mark
LAB_MEASURING=1 timeout 540 "$@"
