#!/bin/bash
# M48 (stage 99 goal 1): the start page under Firefox's layout.frame_rate 0, what draws the watts. One build, dist-t99
# (trial/99 = main + TRIAL99 flags); every arm a trial flag or a sky URL parameter (series-99-m48.sh). ABBA by power
# profile: balanced r1, performance r1, performance r2, balanced r2; each block shuffled: Firefox frame_rate 0 x STATES x
# ARMS, default Firefox x STATES x FF_ARMS, Chromium x STATES x CR_ARMS. WC_START=1 runs: no sends, the warm-up, then
# IDLE s on the start page (package W, client CPU, pictures/s). Then reduce-m48.mjs.
# Rules (stage 99): mains only, never 5173 (own port M48_PORT, default 5501), a trap restores `balanced`, Hyprland's
# idle CPU before and after every block (STOP when over 3 % or 1.5 points over the first block's).
#   notes/research/latency/run-m48.sh                 the series (DRY=1: the plan and its time only)
#   PROFILES="balanced" BLOCKS="balanced:1 balanced:2" ...   a part of it
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s99
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOG=$S/m48.log
mkdir -p "$S"
[ -f "$S/${DIST_NAME:-dist-t99}/index.html" ] || { echo "ABORT: no $S/${DIST_NAME:-dist-t99} (build trial/99: npx vite build --outDir $S/dist-t99)" >&2; exit 1; }
[ "${M48_PORT:-5501}" != 5173 ] || { echo "ABORT: never 5173" >&2; exit 1; }
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
hypr() { HYPR_IDLE_WS=9 $HYPR 10 3; }
hypr_pct() { echo "$1" | awk '{print $3}'; }
if [ -z "$DRY" ]; then
  [ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced at the start" >&2; exit 1; }
  trap 'powerprofilesctl set balanced; echo "# $(date +%T) profile restored: $(powerprofilesctl get)" >> "$LOG"' EXIT
  trap 'exit 130' INT; trap 'exit 143' TERM
  echo "# $(date) M48 start  $(state)" | tee -a "$LOG"
fi
first=
for blk in ${BLOCKS:-balanced:1 performance:1 performance:2 balanced:2}; do
  p=${blk%%:*} r=${blk#*:} b=m48-${p:0:4}-r$r
  if [ -z "$DRY" ]; then
    case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
    [ "$(locked)" = no ] || { echo "STOP: screen locked $(date +%T)" | tee -a "$LOG"; exit 1; }
    if [ "$(powerprofilesctl get)" != "$p" ]; then powerprofilesctl set "$p" || { echo "STOP: cannot set $p" | tee -a "$LOG"; exit 1; }; sleep 20; fi
    h=$(hypr); echo "# $(date +%T) block $b  $(state)  $h" | tee -a "$LOG"
    pc=$(hypr_pct "$h"); [ -n "$first" ] || first=$pc
    if awk -v a="$pc" -v f="$first" 'BEGIN{exit !(a > 3 || a > f + 1.5)}'; then echo "STOP: Hyprland's idle $pc % (first $first %) before $b" | tee -a "$LOG"; exit 1; fi
  fi
  env S93=$S BLOCK_NAME=$b DIST_NAME=${DIST_NAME:-dist-t99} TRIAL_BRANCH=${TRIAL_BRANCH:-trial/99} NOTE="M48 $p r$r" WANT_PROFILE=$p ROUNDS=$r \
    notes/research/latency/series-99-m48.sh > "$S/$b.log" 2>&1 || { echo "ABORT: $b failed ($S/$b.log)" | tee -a "$LOG"; exit 1; }
  [ -z "$DRY" ] || { cat "$S/$b.log"; continue; }
  h=$(hypr); echo "# $(date +%T) block $b ended  $(state)  $h" | tee -a "$LOG"
  pc=$(hypr_pct "$h")
  if awk -v a="$pc" -v f="$first" 'BEGIN{exit !(a > 3 || a > f + 1.5)}'; then echo "STOP: Hyprland's idle $pc % (first $first %) after $b" | tee -a "$LOG"; exit 1; fi
done
[ -n "$DRY" ] || node notes/research/latency/reduce-m48.mjs > "$S/m48-reduced.txt" 2>&1
