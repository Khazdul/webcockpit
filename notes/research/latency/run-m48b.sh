#!/bin/bash
# M48b (stage 99 goal 1, ADR 0199): the start sky's final series. Two builds that differ only by the change:
# dist-m99s = bench/99s-main, dist-f99s = bench/99s-feat (main / feat/99-sky, each + BENCH95, BENCH96, BENCH98 and
# BENCH99S: the sky's paint counters). Rules: stage 99 (rules-99), method of stage 97/98.
#
# Part 1, watts (series-99-m48b.sh, WC_START=1: 15 s warm-up, then IDLE=45 s alone on the start page; sky pinned day
# 13:00 fair and night 23:00 clear, summer). ABBA by profile, and by build inside each profile block:
#   balanced r1: main, feat | performance r1: feat, main | performance r2: main, feat | balanced r2: feat, main
# Runs a state, a build and a sub-block: r1 Firefox frame_rate 0 x2, default Firefox x1, Chromium x1; r2 frame_rate 0
# x1, default Firefox x2. So per profile, state and build: frame_rate 0 three runs, default Firefox three, Chromium one.
# balanced r2 also has one run per build that enters the cockpit (Firefox frame_rate 0, from the night's start page,
# 40 sends, 20 s idle): the sky disposed (no root, no paints between the verifies), the text as on main.
# Part 2, the glass (glass-sky-99.sh, balanced): ONE recorder process, ONE fixed box over the sky (40,160,560,280
# logical), sub-blocks main, feat, feat, main; Firefox frame_rate 0 night and day each; feat also default Firefox night
# and day (the frames' reference). 40 s idle a run, 30 s recorded. Hyprland's idle before and after.
# Mains only; unlocked; never 5173 (own port M48B_PORT, default 5504); a trap restores `balanced`; Hyprland's idle CPU
# before and after every block (STOP when over 3 % or 1.5 points over the first reading); the MEASURING lock is taken
# for the series and removed at its end (a lock held by someone else: ABORT). The prediction file
# s99/notes-m48b.txt must exist before the first run.
# Then: reduce-m48b.mjs > s99/m48b-reduced.txt, sky-glass-99.mjs > s99/m48b-glass.txt.
#
#   notes/research/latency/run-m48b.sh                  the series (about 85 min: part 1 about 71, part 2 about 14)
#   DRY=1 notes/research/latency/run-m48b.sh            the plans and the lib's time estimate, nothing run
#   PARTS="watts" | PARTS="glass" | BLOCKS="balanced:1"  a part of it
cd "$(dirname "$0")/../../.."
S=$HOME/.cache/webcockpit-latency/s99
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
LOCK=$S/MEASURING
LOG=$S/m48b.log
PORT=${M48B_PORT:-5504}
PARTS=${PARTS:-watts glass}
mkdir -p "$S"
[ "$PORT" != 5173 ] || { echo "ABORT: never 5173" >&2; exit 1; }
for d in dist-m99s dist-f99s; do [ -f "$S/$d/index.html" ] || { echo "ABORT: no $S/$d" >&2; exit 1; }; done
locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
state() { echo "bat=$(cat /sys/class/power_supply/BAT*/status | paste -sd,) locked=$(locked) profile=$(powerprofilesctl get) governor=$(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor) load=$(cut -d' ' -f1 /proc/loadavg)"; }
hypr() { HYPR_IDLE_WS=9 $HYPR 10 3; }
hypr_pct() { echo "$1" | awk '{print $3}'; }
too_busy() { awk -v a="$1" -v f="$first" 'BEGIN{exit !(a > 3 || a > f + 1.5)}'; }
if [ -z "$DRY" ]; then
  [ ! -e "$LOCK" ] || { echo "ABORT: $LOCK is held: $(cat "$LOCK")" >&2; exit 1; }
  [ -s "$S/notes-m48b.txt" ] || { echo "ABORT: write the prediction $S/notes-m48b.txt first" >&2; exit 1; }
  [ "$(powerprofilesctl get)" = balanced ] || { echo "ABORT: profile not balanced at the start" >&2; exit 1; }
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "ABORT: on battery" >&2; exit 1;; esac
  echo "m48b $(date -Iseconds)" > "$LOCK"
  trap 'powerprofilesctl set balanced; echo "# $(date +%T) profile restored: $(powerprofilesctl get)" >> "$LOG"; rm -f "$LOCK"' EXIT
  trap 'exit 130' INT; trap 'exit 143' TERM
  echo "# $(date) M48b start  $(state)  builds dist-m99s $(cat "$S/dist-m99s.commit" 2>/dev/null) dist-f99s $(cat "$S/dist-f99s.commit" 2>/dev/null)" | tee -a "$LOG"
fi
first=
check_machine() {
  case "$(cat /sys/class/power_supply/BAT*/status)" in *Discharging*) echo "STOP: on battery $(date +%T)" | tee -a "$LOG"; exit 1;; esac
  [ "$(locked)" = no ] || { echo "STOP: screen locked $(date +%T)" | tee -a "$LOG"; exit 1; }
}
hypr_gate() { # <when>
  local h pc; h=$(hypr); echo "# $(date +%T) $1  $(state)  $h" | tee -a "$LOG"
  pc=$(hypr_pct "$h"); [ -n "$first" ] || first=$pc
  if too_busy "$pc"; then echo "STOP: Hyprland's idle $pc % (first $first %) $1" | tee -a "$LOG"; exit 1; fi
}

case " $PARTS " in *" watts "*)
for blk in ${BLOCKS:-balanced:1 performance:1 performance:2 balanced:2}; do
  p=${blk%%:*} r=${blk#*:}
  case $blk in balanced:1|performance:2) order="m f";; *) order="f m";; esac
  if [ "$r" = 1 ]; then n="FF0_N=2 FF_N=1 CR_N=1"; else n="FF0_N=1 FF_N=2 CR_N=0"; fi
  if [ -z "$DRY" ]; then
    check_machine
    if [ "$(powerprofilesctl get)" != "$p" ]; then powerprofilesctl set "$p" || { echo "STOP: cannot set $p" | tee -a "$LOG"; exit 1; }; sleep 20; fi
    hypr_gate "before $p r$r"
  fi
  for b in $order; do
    bn=m48b-${p:0:4}-r$r-$b
    br=bench/99s-$([ "$b" = m ] && echo main || echo feat)
    ck=; [ "$blk" = balanced:2 ] && ck=1
    [ -z "$DRY" ] || echo "== $bn ($br, $n${ck:+, cockpit})"
    env S93=$S BLOCK_NAME=$bn DIST_NAME=dist-${b}99s BENCH_BRANCH=$br NOTE="M48b $p r$r build $b" WANT_PROFILE=$p ROUNDS=$r $n COCKPIT=$ck M48B_PORT=$PORT \
      notes/research/latency/series-99-m48b.sh > "$S/$bn.log" 2>&1 || { echo "ABORT: $bn failed ($S/$bn.log)" | tee -a "$LOG"; exit 1; }
    [ -z "$DRY" ] || cat "$S/$bn.log"
  done
  [ -n "$DRY" ] || hypr_gate "after $p r$r"
done
;; esac

case " $PARTS " in *" glass "*)
if [ -z "$DRY" ]; then
  check_machine
  [ "$(powerprofilesctl get)" = balanced ] || { powerprofilesctl set balanced; sleep 20; }
  [ -x "$S/glass-sky/glass-cap" ] || { echo "ABORT: no $S/glass-sky/glass-cap (OUT=$S/glass-sky notes/research/balloons/pacing/glass/build.sh)" | tee -a "$LOG"; exit 1; }
fi
[ -z "$DRY" ] || echo "== m48b-glass"
env S93=$S BLOCK_NAME=m48b-glass GLASS_PORT=$PORT HYPR_BASE=$first DRY=$DRY notes/research/balloons/pacing/glass/glass-sky-99.sh > "$S/m48b-glass.log" 2>&1
rc=$?
[ -z "$DRY" ] || cat "$S/m48b-glass.log"
[ $rc -eq 0 ] || { echo "STOP: the glass block ended with $rc ($S/m48b-glass.log)" | tee -a "$LOG"; exit 1; }
[ -n "$DRY" ] || echo "# $(date +%T) glass done  $(state)" | tee -a "$LOG"
;; esac

if [ -z "$DRY" ]; then
  node notes/research/latency/reduce-m48b.mjs > "$S/m48b-reduced.txt" 2>&1
  ls -d "$S"/m48b-glass-* >/dev/null 2>&1 && node notes/research/balloons/pacing/glass/sky-glass-99.mjs "$S"/m48b-glass-*/ > "$S/m48b-glass.txt" 2>&1
  echo "# $(date) M48b end  $(state)" | tee -a "$LOG"
fi
