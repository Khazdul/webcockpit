#!/bin/bash
# Stage 101 (the account mark): runs a command under ~/.cache/webcockpit-latency/s101/MEASURING, taken atomically
# (polling every 60 s while another agent holds it or while the battery is discharging), released in a trap.
#   locked.sh <command...>
S=$HOME/.cache/webcockpit-latency/s101
bat() { cat /sys/class/power_supply/BAT*/status | paste -sd,; }
while :; do
  case "$(bat)" in *Discharging*) echo "# $(date +%T) on battery, waiting" >&2; sleep 60; continue;; esac
  if ( set -C; echo "account-mark $(date -Is) pid $$" > "$S/MEASURING" ) 2>/dev/null; then break; fi
  echo "# $(date +%T) lock held: $(cat "$S/MEASURING" 2>/dev/null)" >&2
  sleep 60
done
trap 'rm -f "$S/MEASURING"' EXIT INT TERM
echo "# $(date +%T) lock taken, bat=$(bat)" >&2
"$@"
