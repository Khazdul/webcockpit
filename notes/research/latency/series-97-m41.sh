#!/bin/bash
# Stage 97, block M41: the final comparison series (goal 5), one build against tt++ and Mudlet.
# One invocation = one profile x one round (PROFILE=performance|balanced, ROUND=n, BLOCK_NAME), every state once, shuffled:
#   pages  firefox0 (layout.frame_rate 0), firefox, chromium  x  skies off, day, night, cloudy  x  scenes u, c
#          off     WC_WEATHER=off, the clock seeded to day
#          day     a still day: the clock seeded to day, the fixture's clear sky, wx-sky:quiet (seeded, wx-seed 1)
#          night   the clock seeded to night (23:00), wx-sky:quiet
#          cloudy  the server's sky clouds ('~'), the clock seeded to day, wx-sky:quiet
#   tt++   in kitty, direct to the bench's server and through MMapper (u, c)
#   Mudlet through MMapper (u, c): its profile points at MMapper's port (commit-bench: CLIENT_PORT = MM_PORT with
#          WC_MMAPPER), in its own rootful Xwayland, keys through XTEST (README §5-6)
# u unprompted text (Char.Vitals + a look reply), c the reply 45 +- 15 ms after a typed `l` (wtype; XTEST for Mudlet).
# The build: dist-f97b = bench/97-feat d163541e (main + Chromium's night on the placeholders + BENCH95/96).
# EXCLUDE / ONLY: extended regexes on "client|scene sky|..." (the lib's way), for cuts and reruns.
# Analysis: notes/research/latency/m41-numbers.mjs (rule W for Firefox, S2 for Chromium, the first commit for the terminals).
. "$(dirname "$0")/series-93-lib.sh"
series_init "${BLOCK_NAME:?}" "$S93/${DIST_NAME:-dist-f97b}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-f97b} = bench/97-feat $(cd "$REPO" && git rev-parse --short bench/97-feat) / profile ${PROFILE:?} round ${ROUND:?} / skies off day night cloudy (wx-sky:quiet) / MMapper $(flatpak info org.mume.MMapper 2>/dev/null | awk '/Version:/{print $2}') / Mudlet 5.1.2 through MMapper / the machine must be at rest"
N=${N:-80}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
plan_profile "$PROFILE"
entries=()
for c in ${CLIENTS:-firefox0 firefox chromium}; do
  pref= # firefox0: the lib's cfg sets layout.frame_rate 0
  for sky in ${SKIES:-off day night cloudy}; do
    case $sky in
      off) b="WC_CLOCK=day~WC_WEATHER=off";;
      day) b="WC_CLOCK=day~WC_WEATHER=on~WC_TRIAL=wx-sky:quiet";;
      night) b="WC_CLOCK=night~WC_WEATHER=on~WC_TRIAL=wx-sky:quiet";;
      cloudy) b="WC_CLOCK=day~WC_WEATHER=clouds~WC_TRIAL=wx-sky:quiet";;
    esac
    for sc in ${SCENES:-u c}; do
      case $sc in u) kv="WC_GMCP=vitals";; c) kv="WC_GMCP=vitals~$CMD";; esac
      entries+=("$c|$sc $sky|all-on|$b~$kv$pref")
    done
  done
done
for sc in ${SCENES:-u c}; do
  t=; [ "$sc" = u ] || t="~$CMD"
  entries+=("kitty|$sc direct|-|WC_GMCP=vitals$t" "kitty|$sc mmapper|-|WC_MMAPPER=1$t" "mudlet|$sc mmapper|-|WC_MMAPPER=1$t")
done
while IFS='|' read -r c l s kv; do
  IFS='~' read -r -a kvs <<< "$kv"
  plan "$BLOCK_NAME r$ROUND $c $l" "$c" "$s" "$N" "${kvs[@]}"
done < <(printf '%s\n' "${entries[@]}" | grep -E -- "${ONLY:-.}" | { if [ -n "$EXCLUDE" ]; then grep -vE -- "$EXCLUDE"; else cat; fi; } | shuf)
series_run
