#!/bin/bash
# Stage 98 M47 (goal 4, TRIAL98B; trial code, never to be merged): the balloons' watts in default Firefox, invisible
# changes only (notes/research/balloons/watts-98.md §5, shortened). One build, dist-b98 (trial/98b); the arm is the
# trial flag. Each run: weather on, the clock seeded (day), wx-sky:quiet, bal:10 (a balloon 1 s after the weather
# starts, then every 10 s; the balloons' own Math.random not seeded: the bench build has no bal-seed), 80 unprompted
# sends (Char.Vitals; the text), then WC_IDLE s with nothing sent (package W, client CPU). No shuffle: ORDER=fwd runs
# the plan in the order below, ORDER=rev reversed (ABBA over two blocks).
# ARMS: client:arm ... (arm: none sc nouse sc+nouse ceil scrig; client: firefox firefox0 chromium).
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M47_PORT:-5499}
[ "$PORT" != 5173 ] || exit 1
series_init "${BLOCK_NAME:-m47}" "$S93/${DIST_NAME:-dist-b98}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-b98} = ${TRIAL_BRANCH:-trial/98b} $(cd "$REPO" && git rev-parse --short ${TRIAL_BRANCH:-trial/98b}) / order ${ORDER:-fwd} / profile balanced / weather on, wx-sky:quiet, clock day, bal:10 / idle ${IDLE:-60} s / the machine must be at rest"
N=${N:-80}
IDLE=${IDLE:-60}
B="WC_CLOCK=day~WC_WEATHER=on~WC_GMCP=vitals~WC_IDLE=$IDLE"
flag() { case $1 in none) echo "";; sc) echo ",bal-sc";; scrig) echo ",bal-sc:rig";; nouse) echo ",bal-nouse";; sc+nouse) echo ",bal-sc,bal-nouse";; ceil) echo ",bal-ceil";; *) echo "unknown arm $1" >&2; return 1;; esac; }
entries=()
for ca in ${ARMS:?ARMS=client:arm ...}; do
  c=${ca%%:*} a=${ca#*:}
  f=$(flag "$a") || exit 1
  entries+=("$c|$a|all-on|$B~WC_TRIAL=wx-sky:quiet,bal:10$f")
done
[ "${ORDER:-fwd}" = rev ] && mapfile -t entries < <(printf '%s\n' "${entries[@]}" | tac)
r=${ROUND:-1}
while IFS='|' read -r c a ps kv; do
  IFS='~' read -r -a kvs <<< "$kv"
  plan "${BLOCK_NAME:-m47} r$r $c $a" "$c" "$ps" "$N" "${kvs[@]}"
done < <(printf '%s\n' "${entries[@]}")
series_run
