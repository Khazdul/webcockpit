#!/bin/bash
# Stage 98, block M42: the loaded clients (goal 1) beside today's bare ones and Firefox instant paint. NOT RUN YET.
# One invocation = one profile x one round (PROFILE=performance|balanced, ROUND=n, BLOCK_NAME), every state once:
#   firefox0  instant paint (layout.frame_rate 0), the weather off, the clock seeded to day (M41's "off" sky)
#   kitty     tt++ in kitty through MMapper, bare                                       (label "mmapper")
#   kitty     tt++ in kitty through MMapper, the synthetic profile loaded/tt/loaded.tin  (label "loaded")
#   mudlet    Mudlet 5.1.2 through MMapper, bare (its own Xwayland, README §5-6)         (label "mmapper")
#   mudlet    Mudlet through MMapper, the synthetic profile loaded/mudlet/loaded.xml    (label "loaded")
#   kitty     the owner's MUME Cockpit through MMapper: loaded/cockpit/cockpit-bench.sh (label "cockpit"), a copy
#             of /home/ole/MUME in a private HOME (the original is never written), tmux + Lua + six panes
#   x scenes u (unprompted: Char.Vitals + a look reply) and c (the reply 45 +- 15 ms after a typed `l`, wtype; XTEST
#   for Mudlet).
# Every terminal row gets the same server bytes: GMCP to MMapper as MUME sends it (WC_GMCP_TCP=1: the login's five
# packages and Char.Vitals in each reply); MMapper passes it on to the clients that ask for GMCP (Mudlet, the loaded
# tt++, Cockpit; not the bare tt++). That differs from M41's terminal rows, which had no GMCP at all.
# Order: ORDER=shuffle (the block's states shuffled, the order kept in $S93/m42-order-<profile>.txt) or
# ORDER=reverse (that file's order backwards): run-m42.sh gives r1 shuffle and r2 reverse (ABBA by block).
# EXCLUDE / ONLY: extended regexes on "client|scene what|..." (the lib's way), for cuts and reruns.
# Analysis: notes/research/latency/m42-numbers.mjs.
. "$(dirname "$0")/series-93-lib.sh"
LOADED=$REPO/notes/research/latency/loaded
DIST=${DIST:-$HOME/.cache/webcockpit-latency/s97/dist-f97b}
series_init "${BLOCK_NAME:?}" "$DIST" v13
export WC_LOADED_DIR=$S93   # the loaded profiles' logs (their stats files are checked after each run)
COCKPIT_DIR=${COCKPIT_DIR:-$S93/cockpit}; export COCKPIT_DIR
COCKPIT_HOME=$COCKPIT_DIR/home
SERIES_NOTE="${NOTE:+$NOTE / }page $(basename "$DIST") / profile ${PROFILE:?} round ${ROUND:?} order ${ORDER:-shuffle} / MMapper $(flatpak info org.mume.MMapper 2>/dev/null | awk '/Version:/{print $2}') / Mudlet 5.1.2 / tt++ $(tt++ -h 2>&1 | grep -o 'TinTin++ [0-9.]*' | head -1) / Cockpit $(cat /home/ole/MUME/VERSION 2>/dev/null) / GMCP to MMapper on / the machine must be at rest"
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
    "kitty|$sc loaded|-|$TERM_BASE~WC_TT_CONFIG=$LOADED/tt/loaded.tin$t"
    "mudlet|$sc mmapper|-|$TERM_BASE$t"
    "mudlet|$sc loaded|-|$TERM_BASE~WC_MUDLET_XML=$LOADED/mudlet/loaded.xml$t"
    "kitty|$sc cockpit|-|$TERM_BASE~WC_KITTY_CMD=$LOADED/cockpit/cockpit-bench.sh~WC_CPU_MARK=WC_COCKPIT_RUN=$COCKPIT_HOME~WC_WARM=25$t"
  )
done
ORDER_FILE=$S93/m42-order-$PROFILE.txt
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

# After each run, the loaded clients' own checks (the lib's run(), wrapped): the profile fired triggers and got GMCP,
# Cockpit logged the run and left nothing running, Mudlet's window filled its Xwayland on the bench's workspace.
eval "lib_run() $(declare -f run | tail -n +2)"
stats_ok() { # <stats file>: the last line's hits and gmcp counters are above zero
  local l; l=$(tail -1 "$1" 2>/dev/null)
  [ -n "$l" ] && awk -v l="$l" 'BEGIN { n = split(l, f, " "); for (i = 1; i < n; i++) v[f[i]] = f[i + 1]; exit !(v["hits"] > 0 && v["gmcp"] > 0) }'
}
run() {
  local label=$1 c=$2 st=$3 n=$4 kvs=" ${*:5} " log name
  name=$(echo "$label" | tr ' /' '__'); log=$DUMPS/$name.out
  case $kvs in *" WC_TT_CONFIG="*|*" WC_MUDLET_XML="*) rm -f "$S93"/tt-loaded-stats.log "$S93"/mudlet-loaded-stats.log;; esac
  lib_run "$@"
  case $kvs in
    *" WC_TT_CONFIG="*) grep -q " tt-config " "$log" || echo "# INVALID: the loaded tt++ profile is not in the header" >> "$OUT"
      stats_ok "$S93/tt-loaded-stats.log" || echo "# INVALID: the loaded tt++ profile fired no trigger or got no GMCP ($S93/tt-loaded-stats.log)" >> "$OUT";;
    *" WC_MUDLET_XML="*) grep -q " mudlet-xml " "$log" || echo "# INVALID: the loaded Mudlet profile is not in the header" >> "$OUT"
      stats_ok "$S93/mudlet-loaded-stats.log" || echo "# INVALID: the loaded Mudlet profile fired no trigger or got no GMCP ($S93/mudlet-loaded-stats.log)" >> "$OUT";;
    *" WC_KITTY_CMD="*) grep -q " kitty-cmd cockpit-bench.sh" "$log" || echo "# INVALID: Cockpit is not in the header" >> "$OUT"
      local rl; rl=$(ls -t "$COCKPIT_HOME"/MUME/data/runs/*/*.log 2>/dev/null | head -1)
      [ -n "$rl" ] && [ "$(wc -l < "$rl")" -ge "$n" ] || echo "# INVALID: Cockpit's run log is missing or short (${rl:-none})" >> "$OUT"
      [ -z "$rl" ] || cp "$rl" "$DUMPS/$name.cockpit-run.log"
      # Nothing of this run's Cockpit may live on (the wrapper kills its tmux server; this is the belt).
      HOME=$COCKPIT_HOME TMUX_TMPDIR=$COCKPIT_DIR/tmux tmux kill-server 2>/dev/null
      local p left=; for p in $(grep -lzxF "WC_COCKPIT_RUN=$COCKPIT_HOME" /proc/[0-9]*/environ 2>/dev/null | cut -d/ -f3); do kill "$p" 2>/dev/null; left="$left $p"; done
      [ -z "$left" ] || echo "# NOTE: Cockpit processes left after the run, killed:$left" >> "$OUT";;
  esac
  case "$c|$kvs" in mudlet*) grep -q '\[0, 214, 1712, 811\]' "$log" || echo "# NOTE: Mudlet's text area is not [0, 214, 1712, 811] (its window did not fill the Xwayland?)" >> "$OUT";; esac
  # A command that never reached the server ends the loop early (seen once with Cockpit and wtype in 50 typed sends).
  grep -qE "^[a-z]+ sends $n " "$log" || echo "# INVALID: fewer than $n sends ($(grep -oE '^[a-z]+ sends [0-9]+' "$log" | head -1); $(grep -m1 '^loop:' "$log"))" >> "$OUT"
  case $kvs in *" WC_GMCP_TCP=1 "*) grep -q " gmcp-tcp on " "$log" || echo "# INVALID: GMCP to MMapper was not on" >> "$OUT";; esac
}
series_run
