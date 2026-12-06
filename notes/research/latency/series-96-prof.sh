#!/bin/bash
# Stage 96: Firefox Profiler recordings with the balloons (lead 4; recordings, not latency numbers). Default Firefox,
# quiet day sky, unprompted text, the trial build DIST_NAME (default dist-t96d). Profiles under $S93/<block>/*.profile.json.
#   S93=$HOME/.cache/webcockpit-latency/s96 BLOCK_NAME=m34p notes/research/latency/series-96-prof.sh
. "$(dirname "$0")/series-93-lib.sh"
series_init "${BLOCK_NAME:-m34p}" "$S93/${DIST_NAME:-dist-t96d}" v13
SERIES_NOTE="Firefox profiles / ${DIST_NAME:-dist-t96d} = trial/96 $(cd "$REPO" && git rev-parse --short trial/96)"
N=${N:-40}
for st in ${STATES:-none bal:10 bal:10,bal-hide dot:body}; do
  t="wx-sky:quiet"; [ "$st" = none ] || t="$t,$st"
  plan "${BLOCK_NAME:-m34p} firefox u quiet $st profile" firefox all-on "$N" WC_CLOCK=day WC_WEATHER=on WC_GMCP=vitals "WC_TRIAL=$t" "WC_PROFILE=$S93/${BLOCK_NAME:-m34p}/$(echo "$st" | tr ':,' '__').profile.json"
done
series_run
