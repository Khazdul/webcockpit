#!/bin/bash
# Stage 94, block M11: where the performance profile's gain comes from, and whether the terminals through MMapper
# gain as much (leads 1 and 3). Machine states, each a segment of the same eight runs in shuffled order:
#   bal        profile balanced (EPP balance_performance), idle states free: the everyday machine
#   bal-c1     balanced, /dev/cpu_dma_latency 100 µs: no idle state deeper than C1E (C6, C8, C10 shut out)
#   perf       profile performance (EPP performance), idle states free
#   perf-c1    performance with the same bound
#   bal-poll   balanced, cpu_dma_latency 0: no idle state at all (about 50 W; four runs per segment only)
# Order: bal bal-c1 perf perf-c1 | perf-c1 bal perf bal-c1 | bal-poll bal bal-poll  (every state twice, bal three times + one short).
# Runs: firefox u text, firefox0 c text, chromium u text, chromium c text (dist-final, weather off, clock seeded),
#       kitty u / c through MMapper, kitty u through MMapper with rooms, mudlet u through MMapper.
# The profile and the bound are put back at the end and when the series dies (lib: cleanup; the bound's holder
# ends with the shell). Every state line has profile, epp, dma and the count of deep idle entries.
. "$(dirname "$0")/series-93-lib.sh"
series_init "${BLOCK_NAME:-m11}" "$HOME/.cache/webcockpit-latency/s93/dist-final" v13
SERIES_NOTE="dist-final = main 2b854792 / machine states (profile x cpu_dma_latency) / weather off, clock seeded: day / MMapper $(flatpak info org.mume.MMapper 2>/dev/null | awk '/Version:/{print $2}') / the machine must be at rest"
N=${N:-120}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
B="WC_CLOCK=day~WC_WEATHER=off~WC_GMCP=vitals"
FULL=("firefox|u text|all-on|$B" "firefox0|c text|all-on|$B~$CMD" "chromium|u text|all-on|$B" "chromium|c text|all-on|$B~$CMD" "kitty|u mmapper|-|WC_MMAPPER=1" "kitty|c mmapper|-|WC_MMAPPER=1~$CMD" "kitty|u mmapper rooms|-|WC_MMAPPER=1~WC_MMAPPER_ROOMS=1" "mudlet|u mmapper|-|WC_MMAPPER=1")
SHORT=("firefox|u text|all-on|$B" "firefox0|c text|all-on|$B~$CMD" "chromium|u text|all-on|$B" "kitty|u mmapper|-|WC_MMAPPER=1")
seg=0
for st in ${STATES:-bal bal-c1 perf perf-c1 perf-c1 bal perf bal-c1 bal-poll bal:short bal-poll}; do
  seg=$((seg + 1))
  short=; case $st in *:short) short=1; st=${st%:short};; esac
  case $st in bal*) plan_profile balanced;; perf*) plan_profile performance;; esac
  case $st in *-c1) plan_dma 100;; *-poll) plan_dma 0; short=1;; *) plan_dma free;; esac
  if [ -n "$short" ]; then entries=("${SHORT[@]}"); else entries=("${FULL[@]}"); fi
  while IFS='|' read -r c l s kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "M11 s$seg $st $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | grep -E -- "${ONLY:-.}" | shuf)
done
plan_dma free
series_run
