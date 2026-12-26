#!/bin/bash
# Measures alone: measure.sh <who> <command...>. Waits for another's measuring and for pictures being
# drawn, holds the mark while the command runs and takes away only its own. look.mjs and lab-shot.sh wait
# for the mark by themselves. A mark older than ten minutes is a dead one. After each measuring the pictures have
# the card as long as it took (half a minute to a little over one); no measuring lasts over two and a half minutes: split it. `measure.sh wait`: only waits.
mark=/tmp/webcockpit-lab-measuring next=/tmp/webcockpit-lab-measuring-next # (when the next measuring may begin)
old() { [ -e $mark ] && [ $(($(date +%s) - $(stat -c %Y $mark 2>/dev/null || date +%s))) -gt 600 ]; }
if [ "$1" = wait ]; then
  [ -n "$LAB_MEASURING" ] && exit 0
  while [ -e $mark ] && ! old; do sleep 1; done; exit 0
fi
me="$1 $$"; shift
first() { local p; for p in $(pgrep -f '^[^ ]*bash [^ -][^ ]*measure\.sh '); do tr '\0' ' ' < /proc/$p/cmdline 2>/dev/null | grep -q 'measure\.sh wait' || ps -o etimes=,pid= -p "$p"; done | sort -k1,1nr -k2,2n | awk 'NR==1{print $2}'; }
turn() { [ "$(date +%s)" -ge "$(cat $next 2>/dev/null || echo 0)" ] && [ ! -e $mark ] && [ "$(first)" = $$ ]; } # (Who has waited longest.)
until turn && (set -C; echo "$me" > $mark) 2>/dev/null; do old && [ "$(cat $mark)" != "$me" ] && mv $mark "$mark.dead.$$" 2>/dev/null && rm -f "$mark.dead.$$"; sleep 1; done # (A dead mark is cleared by whoever waits.)
since=$(date +%s)
end() { local n=$(date +%s) d; [ "$(cat $mark 2>/dev/null)" = "$me" ] || return; d=$((n - since)); [ $d -lt 30 ] && d=30; [ $d -gt 75 ] && d=75; echo $((n + d)) > $next; rm -f $mark; }
trap end EXIT
trap 'exit 130' INT TERM
busy() { for p in $(pgrep -f 'node .*look\.mjs|webcockpit-native[^ ]*/mumecockpit .*--play'); do case "$(cat /proc/$p/comm 2>/dev/null)" in zsh|bash|sh|timeout|'') continue;; esac; pgrep -P "$p" -f 'measure.sh wait' > /dev/null || return 0; done; return 1; } # (Who waits for us is not busy.)
for _ in $(seq 90); do busy || break; sleep 1; done
touch $mark
LAB_MEASURING=1 timeout 150 "$@"
