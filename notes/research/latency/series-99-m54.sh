#!/bin/bash
# Stage 99, block M54 (goal 6): powwow in the client comparison, set up as tt++ and Mudlet were in M41/M42.
# One invocation = one profile x one round (PROFILE=performance|balanced, ROUND=n, BLOCK_NAME), every state once:
#   firefox0  instant paint (layout.frame_rate 0), the weather off, the clock seeded to day (M41/M42's row)
#   kitty     tt++ in kitty through MMapper, bare                                           (label "mmapper")
#   kitty     powwow 2.0.0 in kitty through MMapper, bare: no definition file, its defaults (label "powwow")
#   kitty     powwow through MMapper, the synthetic profile loaded/powwow/loaded.pow        (label "powwow-loaded")
#   x scenes u (unprompted: Char.Vitals + a look reply) and c (the reply 45 +- 15 ms after a typed `l`, wtype).
# The server bytes are M42's for every terminal row: GMCP to MMapper as MUME sends it (WC_GMCP_TCP=1). MMapper passes
# it only to a client that asks: not the bare tt++, and never powwow (it answers WILL GMCP with DONT).
# powwow: WC_POWWOW (default ~/.cache/webcockpit-latency/s99/powwow/inst/bin/powwow, built from github.com/MUME/powwow).
# Order: ORDER=shuffle (shuffled, kept in $S93/m54-order-<profile>.txt) or ORDER=reverse (that file backwards).
# EXCLUDE / ONLY: extended regexes on "client|scene what|..." (the lib's way), for cuts and reruns.
# Analysis: notes/research/latency/m54-numbers.mjs. Run by run-m54.sh.
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M54_PORT:-5505}   # the preview's port (stage 99's brief for this block), not the lib's 5412
LOADED=$REPO/notes/research/latency/loaded
DIST=${DIST:-$HOME/.cache/webcockpit-latency/s97/dist-f97b}
series_init "${BLOCK_NAME:?}" "$DIST" v13
POWWOW=${WC_POWWOW:-$HOME/.cache/webcockpit-latency/s99/powwow/inst/bin/powwow}; export WC_POWWOW=$POWWOW
POWWOW_SRC=${POWWOW_SRC:-$HOME/.cache/webcockpit-latency/s99/powwow/src}
PW_PROFILE=$LOADED/powwow/loaded.pow
# The loaded profile's logs: the directory is written into the profile by gen-profiles.mjs (WC_POWWOW_LOADED_DIR).
PW_LOGS=$(sed -n 's|^#write >("powwow loaded start";"\(.*\)/powwow-loaded.log")$|\1|p' "$PW_PROFILE")
[ -x "$POWWOW" ] || { echo "ABORT: no powwow at $POWWOW" >&2; exit 1; }
[ -n "$PW_LOGS" ] && [ -d "$PW_LOGS" ] || { echo "ABORT: the loaded profile's log directory (${PW_LOGS:-none}) is missing" >&2; exit 1; }
SERIES_NOTE="${NOTE:+$NOTE / }page $(basename "$DIST") / profile ${PROFILE:?} round ${ROUND:?} order ${ORDER:-shuffle} / MMapper $(flatpak info org.mume.MMapper 2>/dev/null | awk '/Version:/{print $2}') / tt++ $(tt++ -h 2>&1 | grep -o 'TinTin++ [0-9.]*' | head -1) / powwow $("$POWWOW" --version 2>&1 | head -1 | grep -o '[0-9][0-9.]*[^ ]*' | head -1) ($(git -C "$POWWOW_SRC" rev-parse --short=8 HEAD 2>/dev/null)) / GMCP to MMapper on / the machine must be at rest"
N=${N:-80}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
TERM_BASE="WC_MMAPPER=1~WC_GMCP=vitals~WC_GMCP_TCP=1"
plan_profile "$PROFILE"
entries=()
for sc in ${SCENES:-u c}; do
  t=; [ "$sc" = u ] || t="~$CMD"
  entries+=(
    "firefox0|$sc off|all-on|WC_CLOCK=day~WC_WEATHER=off~WC_GMCP=vitals$t"
    "kitty|$sc mmapper|-|$TERM_BASE$t"
    "kitty|$sc powwow|-|$TERM_BASE~WC_CLIENT=powwow$t"
    "kitty|$sc powwow-loaded|-|$TERM_BASE~WC_CLIENT=powwow~WC_POWWOW_CONFIG=$PW_PROFILE$t"
  )
done
ORDER_FILE=$S93/m54-order-$PROFILE.txt
mkdir -p "$S93"
if [ "${ORDER:-shuffle}" = reverse ]; then
  [ -s "$ORDER_FILE" ] || { echo "ABORT: no $ORDER_FILE to reverse (run the shuffled round first)" >&2; exit 1; }
  ordered=$(tac "$ORDER_FILE")
else
  ordered=$(printf '%s\n' "${entries[@]}" | grep -E -- "${ONLY:-.}" | { if [ -n "$EXCLUDE" ]; then grep -vE -- "$EXCLUDE"; else cat; fi; } | shuf)
  [ -n "$DRY" ] || printf '%s\n' "$ordered" > "$ORDER_FILE"
fi
while IFS='|' read -r c l s kv; do
  [ -n "$c" ] || continue
  IFS='~' read -r -a kvs <<< "$kv"
  plan "$BLOCK_NAME r$ROUND $c $l" "$c" "$s" "$N" "${kvs[@]}"
done <<< "$ordered"

# After each run, powwow's own checks (the lib's run(), wrapped): the right client in the header, the loaded profile
# fired triggers and wrote its logs, nothing of powwow lives on.
eval "lib_run() $(declare -f run | tail -n +2)"
run() {
  local label=$1 c=$2 st=$3 n=$4 kvs=" ${*:5} " log name
  name=$(echo "$label" | tr ' /' '__'); log=$DUMPS/$name.out
  case $kvs in *" WC_POWWOW_CONFIG="*) rm -f "$PW_LOGS"/powwow-loaded*.log;; esac
  lib_run "$@"
  case $kvs in *" WC_CLIENT=powwow "*)
    grep -q " client powwow" "$log" || echo "# INVALID: powwow is not in the header" >> "$OUT"
    case $kvs in
      *" WC_POWWOW_CONFIG="*)
        grep -q " powwow-config loaded.pow" "$log" || echo "# INVALID: the loaded powwow profile is not in the header" >> "$OUT"
        # The stats line every 5 s: the bench's triggers fired (hits above zero).
        local l; l=$(tail -1 "$PW_LOGS/powwow-loaded-stats.log" 2>/dev/null)
        awk -v l="$l" 'BEGIN { n = split(l, f, " "); for (i = 1; i < n; i++) v[f[i]] = f[i + 1]; exit !(v["hits"] > 0 && v["ticks"] > 0) }' \
          || echo "# INVALID: the loaded powwow profile fired no trigger or its clock did not run ($PW_LOGS/powwow-loaded-stats.log: ${l:-empty})" >> "$OUT"
        # Every reply's lines and its prompt in the log (13 lines and a prompt a reply), the prompt's state line per reply.
        local nl ns; nl=$(wc -l < "$PW_LOGS/powwow-loaded.log" 2>/dev/null || echo 0); ns=$(wc -l < "$PW_LOGS/powwow-loaded-state.log" 2>/dev/null || echo 0)
        [ "$nl" -ge $((n * 10)) ] && [ "$ns" -ge "$n" ] || echo "# INVALID: the loaded powwow profile's logs are short (lines $nl, state $ns for $n sends)" >> "$OUT"
        local f; for f in "$PW_LOGS"/powwow-loaded*.log; do cp "$f" "$DUMPS/$name.$(basename "$f")"; done;;
    esac
    # Nothing of this run's powwow may live on (kitty's end hangs it up; this is the belt): its XDG_CONFIG_HOME is in
    # the bench's tmp dir, which only this series uses.
    local p left=; for p in $(grep -lsa "XDG_CONFIG_HOME=$WC_TMP/commit-bench-" /proc/[0-9]*/environ 2>/dev/null | cut -d/ -f3); do kill "$p" 2>/dev/null && left="$left $p"; done
    [ -z "$left" ] || echo "# NOTE: powwow processes left after the run, killed:$left" >> "$OUT";;
  esac
  grep -qE "^[a-z]+ sends $n " "$log" || echo "# INVALID: fewer than $n sends ($(grep -oE '^[a-z]+ sends [0-9]+' "$log" | head -1); $(grep -m1 '^loop:' "$log"))" >> "$OUT"
  case $kvs in *" WC_GMCP_TCP=1 "*) grep -q " gmcp-tcp on " "$log" || echo "# INVALID: GMCP to MMapper was not on" >> "$OUT";; esac
}
series_run
