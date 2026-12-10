#!/bin/bash
# Stage 103, M70: MMapper's own integrated client (its "Client Panel") with the same ruler as the other clients, next
# to M69's reference row, tt++ in kitty through MMapper. Terminals only, no page, no build.
#
# The ruler is the project's: server socket write -> the client's first Wayland commit with a new buffer after it
# (WAYLAND_DEBUG=1), headed windows on workspace 9. commit-bench.mjs's mode `mmclient` (its header): the flatpak
# org.mume.MMapper (v26.06.0) on a private copy of the owner's settings with MMapper's default docks, on the bench's
# workspace with its whole tiling area (floated over a window already there; kitty shares the tiles with it), the Client Panel's Play button clicked through the compositor's virtual pointer (wlclick.c,
# built to ~/.cache/webcockpit-latency/wlclick), the keys typed into its input line by wtype. The server's bytes are
# kitty/mmapper's (M69's row: WILL GMCP, XML when MMapper asks, no GMCP to the client, no rooms).
# m70-numbers.mjs: MMapper's client by the first commit of its main window whose damage is more than the input
# line's caret (the caret blinks about twice a second, a 20 x 36 px damage of its own), kitty by the first commit.
#
# 8 blocks, one power profile a block, ABBA twice by profile:  p b b p | p b b p  (as M69)
# Every cell once a block, shuffled within the block (the order is kept in s103/series-m70.plan), so four runs a
# cell and profile. Label `<block> r<round> <config> <what>.<scene>`; scene u = text on its own (a look reply every
# 0.3-0.6 s), c = the reply 45 +- 15 ms after a typed `l` + Enter (wtype through the compositor):
# WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 WC_KEYS=wtype.
#   mmclient/mmapper   MMapper's integrated client (mode mmclient)
#   kitty/mmapper      tt++ in kitty through MMapper (M69's row, WC_MMAPPER=1)
# 80 sends a run.
# Before every run: mains, unlocked, workspace 9, the block's profile (else STOP: the series ends), then the
# foreign-load guard (guard-m61.sh). Before every block: the profile is balanced (the lib sets the block's and puts
# balanced back), Hyprland's idle CPU on workspace 9 (STOP over 3 %). /home/ole/MUME is checked unchanged after each
# block (it is only read).
#
#   DRY=1 notes/research/latency/series-103-m70.sh       the plan and the time, nothing run
#   SMOKE=1 notes/research/latency/series-103-m70.sh     every cell once, 8 sends, balanced, then two on performance
#   notes/research/latency/series-103-m70.sh             the series (log: s103/series-m70.log)
#   BLOCKS="6 7 8" ...                                   only these blocks of the plan (after a STOP)
# Reduce: node notes/research/latency/m70-numbers.mjs --json notes/research/latency/review/m70-numbers.json
#           (run at the end -> s103/series-m70-reduced.txt)
cd "$(dirname "$0")/../../.." || exit 1
SELF=notes/research/latency/series-103-m70.sh
S=${S103:-$HOME/.cache/webcockpit-latency/s103}
N_TERM=${N_TERM:-80}
WLCLICK=${WC_WLCLICK:-$HOME/.cache/webcockpit-latency/wlclick}

# ------------------------------------------------------------------ one block
if [ -n "$W70_BLOCK" ]; then
  S93=$S
  . notes/research/latency/series-93-lib.sh
  NO_PAGES=1
  series_init "$W70_BLOCK" "$S/no-pages"
  SERIES_NOTE="M70 / terminals only / profile ${W70_PROFILE:?} / MMapper $(flatpak info org.mume.MMapper 2>/dev/null | awk '/Version:/{print $2}') / tt++ $(tt++ -h 2>&1 | grep -o 'TinTin++ [0-9.]*' | head -1) / the machine must be at rest"
  eval "$(declare -f cfg | sed '1s/cfg/lib_cfg/')"
  cfg() { case $1 in mmclient) M=mmclient P='{}';; *) lib_cfg "$1";; esac; }
  GUARD=$REPO/notes/research/latency/guard-m61.sh
  eval "$(declare -f run | sed '1s/run/lib_run/')"
  stop() { echo "# STOP: $*" >> "$OUT"; echo "STOP: $*" >&2; exit 1; }
  inv() { echo "# INVALID: $*" >> "$OUT"; }
  run() {
    local label=$1 c=$2 n=$4 bad g rc log name what
    name=$(echo "$label" | tr ' /' '__'); log=$DUMPS/$name.out
    what=${label##* }; what=${what%.*}
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, before $label"
    g=$("$GUARD" $$ $W70_ROOT 2>&1); rc=$?
    echo "$g" | sed 's/^/# guard /' >> "$OUT"
    [ $rc -eq 0 ] || stop "foreign load before $label"
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, before $label"
    lib_run "$@"
    [ -s "${log%.out}.json" ] || inv "no dump (the bench failed; see $log)"
    grep -qE "^[a-z]+ sends $n " "$log" || inv "fewer than $n sends ($(grep -oE '^[a-z]+ sends [0-9]+' "$log" | head -1); $(grep -m1 '^loop:' "$log"))"
    grep -q "xml on, gmcp on" "$log" || inv "MMapper did not ask for XML and GMCP (the server's bytes are not M69's)"
    case $c in
      mmclient)
        grep -q "measured window on workspace $BENCH_WS (the bench's)" "$log" || inv "MMapper's window was not on the bench's workspace $BENCH_WS"
        grep -q "Play clicked [0-9]*×, connected" "$log" || inv "MMapper's client did not connect"
        # The text in the panel: the measured surface took commits during the sends (not the map's subsurface).
        grep -q "mmclient: measured surface #" "$log" || inv "no mmclient line in the header";;
    esac
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, after $label"
  }
  # mmclient's start: the window settles 2.5 s, is tiled and clicked (1.5 + 0.3 s) before the connection.
  eval "$(declare -f plan_seconds | sed '1s/plan_seconds/lib_plan_seconds/')"
  plan_seconds() {
    local t e f; t=$(lib_plan_seconds)
    for e in "${PLAN[@]}"; do IFS=$'\t' read -r -a f <<< "$e"; [ "${f[1]}" != mmclient ] || t=$((t + 5)); done
    echo "$t"
  }
  CMD="WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 WC_KEYS=wtype"
  plan_profile "$W70_PROFILE"
  for spec in ${W70_RUNS:?}; do
    id=${spec%%:*} i=${spec#*:}
    c=${id%%/*} ws=${id#*/}; what=${ws%.*} sc=${ws##*.}
    t=; [ "$sc" != c ] || t=" $CMD"
    case "$c/$what" in
      mmclient/mmapper|kitty/mmapper) kv="WC_MMAPPER=1$t";;
      *) echo "unknown cell $id" >&2; exit 1;;
    esac
    # shellcheck disable=SC2086
    plan "$BLOCK r$i $c $ws" "$c" - "$N_TERM" $kv
  done
  # For the caller's sum: the lib's seconds, the guard's 5 s and the pause's 4 s a run.
  [ -z "$DRY" ] || echo "W70_SECONDS=$(($(plan_seconds) + 9 * (${#PLAN[@]} - 1)))"
  series_run
  exit
fi

# ----------------------------------------------------------------- the series
PLANF=$S/series-m70.plan
LOG=$S/series-m70.log
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
mkdir -p "$S"
CELLS="mmclient/mmapper.u mmclient/mmapper.c kitty/mmapper.u kitty/mmapper.c"
PROFILES=(performance balanced balanced performance performance balanced balanced performance)
declare -A ROUND
line() { local name=$1 p=$2 id out=; for id in $3; do ROUND[$p|$id]=$((${ROUND[$p|$id]:-0} + 1)); out="$out $id:${ROUND[$p|$id]}"; done; printf '%s\t%s\t%s\n' "$name" "$p" "${out# }" >> "$PLANF.new"; }
shuffled() { printf '%s\n' $1 | shuf | paste -sd' ' -; }
if [ -n "$SMOKE" ]; then
  PLANF=$S/series-m70-smoke.plan LOG=$S/series-m70-smoke.log
  N_TERM=${SMOKE_N:-8}
  if [ ! -s "$PLANF" ] || [ -n "$REPLAN" ]; then
    rm -f "$PLANF.new"
    line m70smoke-1-b balanced "$CELLS"
    line m70smoke-2-p performance "mmclient/mmapper.u kitty/mmapper.c"
    mv "$PLANF.new" "$PLANF"
  fi
elif [ ! -s "$PLANF" ] || [ -n "$REPLAN" ]; then
  rm -f "$PLANF.new"
  for i in 1 2 3 4 5 6 7 8; do
    p=${PROFILES[$((i - 1))]}
    line "$(printf 'm70-%02d-%s' $i ${p:0:1})" "$p" "$(shuffled "$CELLS")"
  done
  mv "$PLANF.new" "$PLANF"
fi
mapfile -t PLAN_LINES < "$PLANF"
want_block() { [ -z "$BLOCKS" ] && return 0; case " $BLOCKS " in *" $1 "*) return 0;; esac; return 1; }

locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
bat() { cat /sys/class/power_supply/BAT*/status 2>/dev/null | paste -sd, -; }
state() { echo "bat=$(bat) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
unfit() {
  local why=
  case "$(bat)" in *Discharging*) why="on battery";; esac
  [ "$(locked)" = no ] || why="${why:+$why, }screen locked (LockedHint=$(locked))"
  [ "$(powerprofilesctl get)" = balanced ] || why="${why:+$why, }power profile $(powerprofilesctl get), not balanced"
  echo "$why"
}
mume_check() {
  local dirty newer
  dirty=$(git --no-optional-locks -C /home/ole/MUME status --porcelain 2>&1 | wc -l)
  newer=$(find /home/ole/MUME -newer "$1" -not -path '/home/ole/MUME/.git*' 2>/dev/null | head -3 | paste -sd, -)
  echo "mume: porcelain $dirty lines, newer: ${newer:-none}"
}
# Windows already on the bench's workspace share its tiles with the measured client (half the width each).
ws_others() { hyprctl clients -j | jq -r '[.[] | select(.workspace.id == 9)] | map("\(.class) pid \(.pid)") | join(", ")'; }

if [ -n "$DRY" ]; then
  t=0 k=0 runs=0
  for line in "${PLAN_LINES[@]}"; do
    IFS=$'\t' read -r name p r <<< "$line"; k=$((k + 1))
    want_block $k || continue
    out=$(env DRY=1 S103="$S" W70_BLOCK="$name" W70_PROFILE="$p" W70_RUNS="$r" N_TERM="$N_TERM" "$SELF") || { echo "$out"; exit 1; }
    s=$(echo "$out" | sed -n 's/^W70_SECONDS=//p')
    echo "block $k $name ($p): $(echo "$r" | wc -w) runs, about $(((s + 60) / 60)) min"
    [ -z "$VERBOSE" ] || echo "$out" | grep '^  '
    t=$((t + s + 60)); runs=$((runs + $(echo "$r" | wc -w)))
  done
  echo "M70${SMOKE:+ SMOKE}: $runs runs in ${BLOCKS:+blocks $BLOCKS of }${#PLAN_LINES[@]} blocks, about $((t / 60)) min ($(date +%T) -> $(date -d "+$t seconds" +%T)); plan $PLANF"
  echo "now: $(state); unfit: $(unfit | sed 's/^$/no/'); wlclick: $([ -x "$WLCLICK" ] && echo ok || echo "MISSING ($WLCLICK)"); on workspace 9 already: $(ws_others | sed 's/^$/nothing/')"
  exit 0
fi

for t in wtype jq hyprctl powerprofilesctl shuf node flatpak kitty tt++; do command -v $t > /dev/null || { echo "ABORT: $t is missing" >&2; exit 1; }; done
[ -x "$WLCLICK" ] || { echo "ABORT: no $WLCLICK (build notes/research/latency/wlclick.c, see its header)" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
u=$(unfit); [ -z "$u" ] || { echo "ABORT: $u" >&2; exit 1; }
echo "M70${SMOKE:+ smoke} $(date -Is) pid $$" > "$S/MEASURING"
systemd-inhibit --what=idle:sleep --who=wcbench-m70 --why="measurements" sleep infinity > /dev/null 2>&1 &
INHIBIT=$!
trap 'rm -f "$S/MEASURING"; kill $INHIBIT 2> /dev/null; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
echo "# $(date -Is) M70${SMOKE:+ SMOKE} start pid $$  $(state)  $(kitty --version | cut -c1-12) / MMapper $(flatpak info org.mume.MMapper | awk '/Version:/{print $2}') / $(uname -r)  tools $(git rev-parse --short=8 HEAD)  N_TERM=$N_TERM${BLOCKS:+ BLOCKS=$BLOCKS}  on workspace 9 already: $(ws_others | sed 's/^$/nothing/')" | tee -a "$LOG"
k=0
for line in "${PLAN_LINES[@]}"; do
  IFS=$'\t' read -r name p r <<< "$line"; k=$((k + 1))
  want_block $k || continue
  resume="go on with BLOCKS=\"$(seq -s' ' $k ${#PLAN_LINES[@]})\""
  u=$(unfit); [ -z "$u" ] || { echo "# $(date +%T) STOP before $name: $u; $resume" | tee -a "$LOG"; exit 1; }
  h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $name: $h; $resume" | tee -a "$LOG"; exit 1; }
  if [ -e "$S/$name.txt" ]; then old=$S/$name.aborted-$(date +%H%M%S); mkdir -p "$old"; mv "$S/$name.txt" "$S/$name.log" "$S/$name" "$old/" 2> /dev/null; echo "# $name was there: moved to $old" | tee -a "$LOG"; fi
  stamp=$S/.stamp-$name; touch "$stamp"
  echo "# $(date +%T) block $k $name ($p; $(echo "$r" | wc -w) runs)  $(state)  $h" | tee -a "$LOG"
  env S103="$S" W70_BLOCK="$name" W70_PROFILE="$p" W70_RUNS="$r" W70_ROOT=$$ N_TERM="$N_TERM" "$SELF" > "$S/$name.log" 2>&1 || { echo "# $(date +%T) STOP: $name failed ($(tail -1 "$S/$name.log")); $resume" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $name ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)  INVALID lines: $(grep -c '^# INVALID' "$S/$name.txt")  $(mume_check "$stamp")" | tee -a "$LOG"
done
echo "# $(date -Is) M70${SMOKE:+ SMOKE} end  $(state)" | tee -a "$LOG"
if [ -z "$SMOKE" ] && [ -z "$NO_REDUCE" ]; then
  node notes/research/latency/m70-numbers.mjs --json notes/research/latency/review/m70-numbers.json > "$S/series-m70-reduced.txt" 2>&1
  echo "reduced: $S/series-m70-reduced.txt" | tee -a "$LOG"
fi
