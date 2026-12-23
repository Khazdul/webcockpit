#!/bin/bash
# Stage 107, M71: the released desktop app (0.1.0) with the same ruler as the other clients, beside powwow and tt++
# through MMapper (M69's rows, the check that the machine reads as it did). Made from series-103-m70.sh.
#
# The ruler is the project's: server socket write -> the client's first Wayland commit with a new buffer after it, on
# an empty workspace (19). The app says before each picture whether it brings game text (--marks), so a picture of the
# weather or the map never passes for the reply's.
#
# 8 blocks, one power profile a block:  p b b p | p b b p  (as M69 and M70). Every cell once a block, shuffled, so four
# runs a cell and profile. Label `<block> r<round> <config> <what>.<scene>`; u = text on its own, c = the reply
# 45 +- 15 ms after a typed `l` + Enter (wtype).
#   app/off     connected directly, the browsers' GMCP (vitals), default panes (Character, Group, Map, Comm), weather off; 80 sends
#   app/day, app/night, app/cloudy   the same with the weather on, the skies of M69's pages; 200 sends
#   app/play    as in play: every pane open, a cloudy sky, each reply a new room (the map moves) and vitals, and a
#               group-mate's vitals twice a second; 200 sends
#   app/mmapper through MMapper, weather off: powwow's bytes and route; 80 sends
#   powwow/mmapper, kitty/mmapper (tt++)   M69's rows; 80 sends
# The app starts on a fresh folder each run (native-seed.mjs), without an account (--cloud none).
# Before every run: mains, unlocked, the workspace, the profile (else STOP), and guard-m61.sh. During every run a sampler
# notes processes outside the bench over 40 % of a core; a run with one is INVALID, and is made again (at most twice).
#
#   DRY=1 ...   the plan      SMOKE=1 ...   every cell once, 8 sends      BLOCKS="6 7 8" ...   after a STOP
# Reduce: node notes/research/latency/m71-numbers.mjs --json notes/research/latency/review/m71-numbers.json
cd "$(dirname "$0")/../../.." || exit 1
SELF=notes/research/latency/series-107-m71.sh
S=${S107:-$HOME/.cache/webcockpit-latency/s107}
N_TERM=${N_TERM:-80}
N_SKY=${N_SKY:-200}
APP_DIR=${APP_DIR:-$HOME/.cache/webcockpit-latency/desktop-0.1.0}   # squashfs-root (the released AppImage, unpacked), template, defaults.json
export WC_NATIVE_CMD=$APP_DIR/squashfs-root/usr/bin/mumecockpit
WS=${WS:-19}

# ------------------------------------------------------------------ one block
if [ -n "$W71_BLOCK" ]; then
  S93=$S
  . notes/research/latency/series-93-lib.sh
  NO_PAGES=1 BENCH_WS=$WS
  series_init "$W71_BLOCK" "$S/no-pages"
  SERIES_NOTE="M71 / terminals only / profile ${W71_PROFILE:?} / MMapper $(flatpak info org.mume.MMapper 2>/dev/null | awk '/Version:/{print $2}') / tt++ $(tt++ -h 2>&1 | grep -o 'TinTin++ [0-9.]*' | head -1) / the machine must be at rest"
  eval "$(declare -f cfg | sed '1s/cfg/lib_cfg/')"
  cfg() { case $1 in app) M=native P='{}';; powwow) M=kitty P='{}';; *) lib_cfg "$1";; esac; }
  GUARD=$REPO/notes/research/latency/guard-m61.sh
  eval "$(declare -f run | sed '1s/run/lib_run/')"
  # One line per sample and process outside the bench over 40 % of a core (one sample: 3 s). The compositor draws for the bench.
  sampler() {
    while :; do
      LC_ALL=C top -b -n 2 -d 3 -w 512 -o %CPU 2> /dev/null | awk '/^top/{n++} n==2 && $1 ~ /^[0-9]+$/ && $9 > 40 && $12 !~ /^(Hyprland|kitty|tt\+\+|powwow|mmapper|mumecoc|top|bwrap)/ { print $1, $12 }' |
        while read -r pid name; do
          a=$pid; while [ "${a:-1}" -gt 1 ] && [ "$a" != $$ ]; do a=$(sed 's/.*) //' "/proc/$a/stat" 2> /dev/null | cut -d' ' -f2); done
          [ "$a" = $$ ] || echo "$name"   # not in the bench's own tree
        done >> "$1"
      sleep 1
    done
  }
  stop() { echo "# STOP: $*" >> "$OUT"; echo "STOP: $*" >&2; exit 1; }
  inv() { echo "# INVALID: $*" >> "$OUT"; }
  run() {
    local label=$1 c=$2 n=$4 bad g rc log name what
    name=$(echo "$label" | tr ' /' '__'); log=$DUMPS/$name.out
    what=${label##* }; what=${what%.*}
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, before $label"
    g=$("$GUARD" $$ $W71_ROOT 2>&1); rc=$?
    echo "$g" | sed 's/^/# guard /' >> "$OUT"
    [ $rc -eq 0 ] || stop "foreign load before $label"
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, before $label"
    if [ "$c" = app ]; then
      local w=on ck=day pa=default
      case $what in off|mmapper) w=off;; night) ck=night;; play) pa=all;; esac
      node --no-warnings notes/research/latency/native-seed.mjs "$S/app" "$APP_DIR/template" "$APP_DIR/defaults.json" $w $ck $pa || stop "no folder for the app"
    fi
    sampler "$log.load" & local sp=$!
    lib_run "$@"
    kill $sp 2> /dev/null; wait $sp 2> /dev/null
    [ -s "${log%.out}.json" ] || inv "no dump (the bench failed; see $log)"
    grep -qE "^[a-z]+ sends $n " "$log" || inv "fewer than $n sends ($(grep -m1 '^loop:' "$log"))"
    [ "$what" != mmapper ] || grep -q "xml on, gmcp on" "$log" || inv "MMapper did not ask for XML and GMCP"
    [ ! -s "$log.load" ] || inv "load beside the bench: $(sort "$log.load" | uniq -c | sort -rn | head -3 | tr -s ' \n' ' ')"
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, after $label"
    # Made again under a new round's number (r2 -> r12 -> r112); the reducer leaves the INVALID one out.
    if [ -s "$log.load" ] && [ "${TRY:-0}" -lt 2 ]; then TRY=$((${TRY:-0} + 1)); run "$(echo "$label" | sed -E 's/ r([0-9]+) / r1\1 /')" "${@:2}"; TRY=0; fi
  }
  CMD="WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 WC_KEYS=wtype"
  plan_profile "$W71_PROFILE"
  for spec in ${W71_RUNS:?}; do
    id=${spec%%:*} i=${spec#*:}
    c=${id%%/*} ws=${id#*/}; what=${ws%.*} sc=${ws##*.}
    t=; [ "$sc" != c ] || t="$CMD"
    n=$N_TERM; A="WC_NATIVE_WS=1 WC_GMCP=vitals"
    case "$c/$what" in
      app/off) kv="$A";;
      app/day|app/night) n=$N_SKY kv="$A";;
      app/cloudy) n=$N_SKY kv="$A WC_WEATHER=clouds";;
      app/play) n=$N_SKY kv="WC_NATIVE_WS=1 WC_GMCP=1 WC_WEATHER=clouds WC_GROUP_HZ=2";;
      app/mmapper|kitty/mmapper) kv="WC_MMAPPER=1";;
      powwow/mmapper) kv="WC_MMAPPER=1 WC_CLIENT=powwow";;
      *) echo "unknown cell $id" >&2; exit 1;;
    esac
    [ "$c" != app ] || args="WC_NATIVE_ARGS=--cloud none --dir $S/app --enter --marks"
    [ "$c" = app ] || args=WC_NONE=1
    # shellcheck disable=SC2086
    plan "$BLOCK r$i $c $ws" "$c" - "$n" $kv "$args" $t
  done
  # For the caller's sum: the lib's seconds, the guard's 5 s and the pause's 4 s a run.
  [ -z "$DRY" ] || echo "W71_SECONDS=$(($(plan_seconds) + 9 * (${#PLAN[@]} - 1)))"
  series_run
  exit
fi

# ----------------------------------------------------------------- the series
PLANF=$S/series-m71.plan
LOG=$S/series-m71.log
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
mkdir -p "$S"
CELLS=; for x in app/off app/day app/night app/cloudy app/play app/mmapper powwow/mmapper kitty/mmapper; do CELLS="$CELLS $x.u $x.c"; done; CELLS=${CELLS# }
PROFILES=(performance balanced balanced performance performance balanced balanced performance)
declare -A ROUND
line() { local name=$1 p=$2 id out=; for id in $3; do ROUND[$p|$id]=$((${ROUND[$p|$id]:-0} + 1)); out="$out $id:${ROUND[$p|$id]}"; done; printf '%s\t%s\t%s\n' "$name" "$p" "${out# }" >> "$PLANF.new"; }
shuffled() { printf '%s\n' $1 | shuf | paste -sd' ' -; }
if [ -n "$SMOKE" ]; then
  PLANF=$S/series-m71-smoke.plan LOG=$S/series-m71-smoke.log
  export N_TERM=${SMOKE_N:-8} N_SKY=${SMOKE_N:-8}
  if [ ! -s "$PLANF" ] || [ -n "$REPLAN" ]; then
    rm -f "$PLANF.new"
    line m71smoke-1-b balanced "$CELLS"
    line m71smoke-2-p performance "app/off.c app/play.u"
    mv "$PLANF.new" "$PLANF"
  fi
elif [ ! -s "$PLANF" ] || [ -n "$REPLAN" ]; then
  rm -f "$PLANF.new"
  for i in 1 2 3 4 5 6 7 8; do
    p=${PROFILES[$((i - 1))]}
    line "$(printf 'm71-%02d-%s' $i ${p:0:1})" "$p" "$(shuffled "$CELLS")"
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
ws_others() { hyprctl clients -j | jq -r '[.[] | select(.workspace.id == '$WS')] | map("\(.class) pid \(.pid)") | join(", ")'; }

if [ -n "$DRY" ]; then
  t=0 k=0 runs=0
  for line in "${PLAN_LINES[@]}"; do
    IFS=$'\t' read -r name p r <<< "$line"; k=$((k + 1))
    want_block $k || continue
    out=$(env DRY=1 S107="$S" W71_BLOCK="$name" W71_PROFILE="$p" W71_RUNS="$r" N_TERM="$N_TERM" N_SKY="$N_SKY" WS="$WS" "$SELF") || { echo "$out"; exit 1; }
    s=$(echo "$out" | sed -n 's/^W71_SECONDS=//p')
    echo "block $k $name ($p): $(echo "$r" | wc -w) runs, about $(((s + 60) / 60)) min"
    [ -z "$VERBOSE" ] || echo "$out" | grep '^  '
    t=$((t + s + 60)); runs=$((runs + $(echo "$r" | wc -w)))
  done
  echo "M71${SMOKE:+ SMOKE}: $runs runs in ${BLOCKS:+blocks $BLOCKS of }${#PLAN_LINES[@]} blocks, about $((t / 60)) min ($(date +%T) -> $(date -d "+$t seconds" +%T)); plan $PLANF"
  echo "now: $(state); unfit: $(unfit | sed 's/^$/no/'); on workspace $WS already: $(ws_others | sed 's/^$/nothing/')"
  exit 0
fi

for t in wtype jq hyprctl powerprofilesctl shuf node flatpak kitty tt++; do command -v $t > /dev/null || { echo "ABORT: $t is missing" >&2; exit 1; }; done
[ -x "$WC_NATIVE_CMD" ] && [ -s "$APP_DIR/template/data.sqlite" ] || { echo "ABORT: no app in $APP_DIR" >&2; exit 1; }
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
u=$(unfit); [ -z "$u" ] || { echo "ABORT: $u" >&2; exit 1; }
echo "M71${SMOKE:+ smoke} $(date -Is) pid $$" > "$S/MEASURING"
systemd-inhibit --what=idle:sleep --who=wcbench-m71 --why="measurements" sleep infinity > /dev/null 2>&1 &
INHIBIT=$!
trap 'rm -f "$S/MEASURING"; kill $INHIBIT 2> /dev/null; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
echo "# $(date -Is) M71${SMOKE:+ SMOKE} start pid $$  $(state)  $(kitty --version | cut -c1-12) / MMapper $(flatpak info org.mume.MMapper | awk '/Version:/{print $2}') / $(uname -r)  tools $(git rev-parse --short=8 HEAD)  N_TERM=$N_TERM${BLOCKS:+ BLOCKS=$BLOCKS}  on workspace $WS already: $(ws_others | sed 's/^$/nothing/')" | tee -a "$LOG"
k=0
for line in "${PLAN_LINES[@]}"; do
  IFS=$'\t' read -r name p r <<< "$line"; k=$((k + 1))
  want_block $k || continue
  resume="go on with BLOCKS=\"$(seq -s' ' $k ${#PLAN_LINES[@]})\""
  u=$(unfit); [ -z "$u" ] || { echo "# $(date +%T) STOP before $name: $u; $resume" | tee -a "$LOG"; exit 1; }
  h=$(HYPR_IDLE_WS=$WS $HYPR 10 3) || { echo "# $(date +%T) STOP before $name: $h; $resume" | tee -a "$LOG"; exit 1; }
  if [ -e "$S/$name.txt" ]; then old=$S/$name.aborted-$(date +%H%M%S); mkdir -p "$old"; mv "$S/$name.txt" "$S/$name.log" "$S/$name" "$old/" 2> /dev/null; echo "# $name was there: moved to $old" | tee -a "$LOG"; fi
  stamp=$S/.stamp-$name; touch "$stamp"
  echo "# $(date +%T) block $k $name ($p; $(echo "$r" | wc -w) runs)  $(state)  $h" | tee -a "$LOG"
  env S107="$S" W71_BLOCK="$name" W71_PROFILE="$p" W71_RUNS="$r" W71_ROOT=$$ N_TERM="$N_TERM" N_SKY="$N_SKY" WS="$WS" "$SELF" > "$S/$name.log" 2>&1 || { echo "# $(date +%T) STOP: $name failed ($(tail -1 "$S/$name.log")); $resume" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $name ended  $(state)  $(HYPR_IDLE_WS=$WS $HYPR 10 3)  INVALID lines: $(grep -c '^# INVALID' "$S/$name.txt")  $(mume_check "$stamp")" | tee -a "$LOG"
done
echo "# $(date -Is) M71${SMOKE:+ SMOKE} end  $(state)" | tee -a "$LOG"
if [ -z "$SMOKE" ] && [ -z "$NO_REDUCE" ]; then
  node notes/research/latency/m71-numbers.mjs --json notes/research/latency/review/m71-numbers.json > "$S/series-m71-reduced.txt" 2>&1
  echo "reduced: $S/series-m71-reduced.txt" | tee -a "$LOG"
fi
