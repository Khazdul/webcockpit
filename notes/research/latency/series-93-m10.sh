#!/bin/bash
# Stage 93, block M10: the machine's power profile (powerprofilesctl: balanced is the everyday one, performance
# the other). Four segments, balanced / performance / balanced / performance (A B A B); in each the same seven
# runs in shuffled order on dist-final, the weather off, the game clock seeded to a day:
#   firefox u text, firefox c text, firefox0 c text, chromium u text, chromium c text, kitty u, kitty c.
# The lib switches the profile (`plan_profile`: 20 s to settle), writes the profile, cpu0's scaling_governor and
# energy_performance_preference in every run's state line, marks a run INVALID when the profile is not the
# segment's, and puts the profile the machine had back at the end (saved in power-profile.saved beside the
# brightness file; the file goes only after a successful restore).
. "$(dirname "$0")/series-93-lib.sh"
# BLOCK_NAME and ONLY (a grep -E pattern on "client|label") are for trials: another result file, a part of the plan.
series_init "${BLOCK_NAME:-m10}" "$S93/dist-final" v13
SERIES_NOTE="dist-final = main 2b854792 (settings version 13) / power profiles ${PROFILES_AB:-balanced performance balanced performance} / weather off, game clock seeded: day / the machine must be at rest"
N=${N:-120}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
B="WC_CLOCK=day~WC_WEATHER=off~WC_GMCP=vitals"
seg=0
for prof in ${PROFILES_AB:-balanced performance balanced performance}; do
  seg=$((seg + 1))
  plan_profile "$prof"
  entries=("firefox|u text|all-on|$B" "firefox|c text|all-on|$B~$CMD" "firefox0|c text|all-on|$B~$CMD" "chromium|u text|all-on|$B" "chromium|c text|all-on|$B~$CMD" "kitty|u|-|WC_WAY=direct" "kitty|c|-|WC_WAY=direct~$CMD")
  while IFS='|' read -r c l s kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "M10 s$seg $prof $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | grep -E -- "${ONLY:-.}" | shuf)
done
series_run
