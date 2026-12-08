#!/bin/bash
# M48c (stage 99 goal 1, ADR 0199, r16 F7): the engagement check on `main` as merged. After ADR 0198 only the sky's own
# test (SKY_ASAP) can put its loop on the timer. One production build of bench/99-final (main + BENCH95/96/98/99S),
# s99/dist-k99; Firefox frame_rate 0 on the start page, day and night, two runs each (series-99-m48b.sh, WC_START=1,
# 45 s idle), `balanced`, no glass. Expect data-sky-clock 'timer', 60 steps a second, package W in M48b's feat range
# (13.0-14.9 W). MEASURING taken (a trap removes it), Hyprland's idle before and after, mains and unlocked.
#   notes/research/latency/run-m48c.sh      (DRY=1: the plan only)
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s99
LOCK=$S/MEASURING LOG=$S/m48c.log PORT=${M48B_PORT:-5504}
[ "$PORT" != 5173 ] || { echo "ABORT: never 5173" >&2; exit 1; }
[ -f "$S/dist-k99/index.html" ] || { echo "ABORT: no $S/dist-k99" >&2; exit 1; }
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
hypr() { HYPR_IDLE_WS=9 notes/research/balloons/pacing/glass/hypr-idle.sh 10 3; }
if [ -z "$DRY" ]; then
  [ ! -e "$LOCK" ] || { echo "ABORT: $LOCK is held: $(cat "$LOCK")" >&2; exit 1; }
  [ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced" >&2; exit 1; }
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "ABORT: on battery" >&2; exit 1;; esac
  [ "$(locked)" = no ] || { echo "ABORT: screen locked" >&2; exit 1; }
  echo "m48c $(date -Iseconds)" > "$LOCK"
  trap 'powerprofilesctl set balanced; rm -f "$LOCK"; echo "# $(date +%T) lock removed, profile $(powerprofilesctl get)" >> "$LOG"' EXIT
  trap 'exit 130' INT; trap 'exit 143' TERM
  h=$(hypr); echo "# $(date) M48c start  $(state)  $h  build $(cat "$S/dist-k99.commit")" | tee -a "$LOG"
  pc=$(echo "$h" | awk '{print $3}'); awk -v a="$pc" 'BEGIN{exit !(a > 3)}' && { echo "STOP: Hyprland's idle $pc %" | tee -a "$LOG"; exit 1; }
fi
env S93=$S BLOCK_NAME=m48c-bala-r1-f DIST_NAME=dist-k99 BENCH_BRANCH=bench/99-final NOTE="M48c main as merged" WANT_PROFILE=balanced ROUNDS=1 \
  FF0_N=2 FF_N=0 CR_N=0 M48B_PORT=$PORT notes/research/latency/series-99-m48b.sh > "$S/m48c.out" 2>&1 || { echo "ABORT: the block failed ($S/m48c.out)" | tee -a "$LOG"; exit 1; }
[ -z "$DRY" ] || { cat "$S/m48c.out"; exit 0; }
h=$(hypr); echo "# $(date +%T) M48c end  $(state)  $h" | tee -a "$LOG"
node notes/research/latency/reduce-m48b.mjs m48c-bala-r1-f > "$S/m48c-reduced.txt" 2>&1
